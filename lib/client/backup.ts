/**
 * Backup file: moves "Your decks", review progress and edit keys between
 * devices without an account. The file is made and read in the browser only.
 *
 * Restoring only ever adds: decks already on this device keep their title and
 * edit key, and each card keeps whichever progress has more reviews.
 */
import { z } from "zod";
import { addDays, dayKey, MAX_BOX, mergeDeckSrs, setExamDate } from "@/lib/study/srs";
import { getEditToken, saveEditToken } from "./editTokens";
import { listMyDecks, MAX_MY_DECKS, saveMyDecks, type SavedDeck } from "./myDecks";
import { loadDeckSrs, saveDeckSrs } from "./srsStore";

const MAX_FILE_CHARS = 5_000_000;

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => addDays(d, 0) === d);
const Count = z.number().int().min(0).max(1_000_000);
const When = z.iso.datetime({ offset: true });

const DeckSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(200),
  cardCount: z.number().int().min(0).max(1000),
  createdAt: When,
  expiresAt: When.nullable(),
  editToken: z.string().regex(/^[\w-]{16,100}$/).optional(),
  progress: z
    .object({
      cards: z.record(z.uuid(), z.object({ box: z.number().int().min(1).max(MAX_BOX), due: Day, reviews: Count, lapses: Count })),
      newDay: Day.or(z.literal("")),
      newCount: Count,
      exam: Day.optional(),
    })
    .optional(),
});

const BackupSchema = z.object({
  app: z.literal("slidecram"),
  version: z.literal(1),
  decks: z.array(DeckSchema).min(1).max(MAX_MY_DECKS),
});

export function createBackup(): string {
  const decks = listMyDecks().flatMap((d) => {
    const progress = loadDeckSrs(d.id);
    const entry = { ...d, editToken: getEditToken(d.id) ?? undefined, progress: Object.keys(progress.cards).length || progress.exam ? progress : undefined };
    // A damaged entry would make the whole file fail to restore, so leave it out.
    const checked = DeckSchema.safeParse(entry);
    return checked.success ? [checked.data] : [];
  });
  return JSON.stringify({ app: "slidecram", version: 1, decks });
}

export interface RestoreResult {
  added: number;
  updated: number;
  /** Decks left out because the list is full. */
  noRoom: number;
}

/** Checks the whole file before saving anything. Throws an Error with a message for the student. */
export function restoreBackup(text: string, now = Date.now()): RestoreResult {
  let backup: z.infer<typeof BackupSchema>;
  try {
    if (text.length > MAX_FILE_CHARS) throw new Error("too long");
    backup = BackupSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("This isn't a SlideCram backup file, or it's damaged. Nothing was changed.");
  }

  const live = backup.decks.filter((d) => !d.expiresAt || Date.parse(d.expiresAt) > now);
  if (live.length === 0) throw new Error("The decks in this backup have expired, so there's nothing to restore.");

  const mine = new Map<string, SavedDeck>(listMyDecks(now).map((d) => [d.id, d]));
  const result: RestoreResult = { added: 0, updated: 0, noRoom: 0 };
  let saved = true;
  for (const { editToken, progress, ...deck } of live) {
    const here = mine.get(deck.id);
    if (!here && mine.size >= MAX_MY_DECKS) {
      result.noRoom++;
      continue;
    }
    if (here) result.updated++;
    else result.added++;
    const laterExpiry = here?.expiresAt && deck.expiresAt && Date.parse(deck.expiresAt) > Date.parse(here.expiresAt) ? deck.expiresAt : here?.expiresAt;
    mine.set(deck.id, here ? { ...here, expiresAt: laterExpiry ?? null } : deck);
    if (editToken && !getEditToken(deck.id)) saved = saveEditToken(deck.id, editToken) && saved;
    if (progress) {
      const merged = mergeDeckSrs(loadDeckSrs(deck.id), progress);
      // Cards from the other side may be due too late for the exam date that was kept.
      saved = saveDeckSrs(deck.id, merged.exam ? setExamDate(merged, merged.exam, dayKey(new Date(now))) : merged) && saved;
    }
  }
  saved = saveMyDecks([...mine.values()]) && saved;
  if (!saved) throw new Error("Your browser's storage is full or blocked, so the backup couldn't be fully restored.");
  return result;
}
