import "server-only";
import { consumeRateLimit, hashIp, refundRateLimit } from "@/lib/db";
import { clientIp } from "@/lib/http";

/**
 * Daily limits, in three layers:
 * - device: the limit students see. The id is random and sent by the browser,
 *   so it can be forged;
 * - network (IP address): stops a script that keeps inventing device ids, and
 *   is high enough for a campus where many students share one address;
 * - everyone: protects the free Gemini quota.
 */
export const DECKS_PER_DEVICE = 5;
export const DECKS_PER_NETWORK = 40;
const DEFAULT_DECKS_OVERALL = 200;
/** Slide-image batches allowed for each deck allowed (a batch is up to 6 slides). */
const VISION_BATCHES_PER_DECK = 8;

type Kind = "deck" | "vision";
type Layer = "network" | "device" | "everyone";

function decksOverall(): number {
  const raw = process.env.DAILY_DECK_CAP?.trim();
  return raw && /^\d+$/.test(raw) ? Number(raw) : DEFAULT_DECKS_OVERALL;
}

const RESET = "It resets at midnight (UTC).";
const MESSAGES: Record<Kind, Record<Layer, string>> = {
  deck: {
    device: `You've made ${DECKS_PER_DEVICE} decks on this device today, which is the daily limit for this free app. ${RESET} Your existing decks still work.`,
    network: `Your network has made ${DECKS_PER_NETWORK} decks today, which is the limit for one network. Everyone on the same Wi-Fi shares it, so try mobile data. ${RESET}`,
    everyone: `SlideCram has reached today's limit for everyone, which keeps it within its free AI quota. ${RESET} Your existing decks still work.`,
  },
  vision: {
    device: `This device has reached today's limit for reading scanned slides. ${RESET} A PDF with selectable text doesn't need this.`,
    network: `Your network has reached today's limit for reading scanned slides. Everyone on the same Wi-Fi shares it, so try mobile data. ${RESET}`,
    everyone: `SlideCram has reached today's limit for reading scanned slides, for everyone. ${RESET} A PDF with selectable text doesn't need this.`,
  },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type LimitResult = { ok: true; refund: () => Promise<void> } | { ok: false; code: string; message: string };

/** Use one unit of every layer, or none if any layer is full. Throws if the database is down. */
export async function consumeDaily(req: Request, kind: Kind): Promise<LimitResult> {
  const ip = clientIp(req);
  const id = req.headers.get("x-device-id");
  // Requests without a valid id share one device's allowance per network.
  const device = id && UUID.test(id) ? id.toLowerCase() : `none:${ip}`;
  const scale = kind === "vision" ? VISION_BATCHES_PER_DECK : 1;
  // Network first, so forged ids stop adding device rows once the network is full.
  const layers: [Layer, string, number][] = [
    ["network", ip, DECKS_PER_NETWORK],
    ["device", device, DECKS_PER_DEVICE],
    ["everyone", "all", decksOverall()],
  ];

  const used: string[] = [];
  const refund = async () => {
    await Promise.all(used.splice(0).map((key) => refundRateLimit(key).catch(() => {})));
  };
  try {
    for (const [layer, who, decks] of layers) {
      const key = hashIp(`${kind}:${layer}:${who}`);
      const allowed = await consumeRateLimit(key, decks * scale);
      // The counter goes up even when refused, so a refusal is refunded too.
      used.push(key);
      if (!allowed) {
        await refund();
        return { ok: false, code: `rate-limit-${layer}`, message: MESSAGES[kind][layer] };
      }
    }
  } catch (err) {
    await refund();
    throw err;
  }
  return { ok: true, refund };
}
