import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Card, CardKind, Chunk, Deck } from "@/lib/types";
import { ADDED_BY_HAND } from "@/lib/cardSource";
import { EXTEND_BELOW_DAYS, daysAfter, freshExpiry } from "@/lib/deckExpiry";

/**
 * Data access. Server-only: uses the Supabase service-role key, which must
 * never reach the browser. RLS is on with no policies, so this key is the
 * only way in.
 */

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  // Strip whitespace: keys pasted into dashboards often pick up stray line breaks.
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.replace(/\s+/g, "");
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set on the server.");
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newEditToken = () => randomBytes(24).toString("base64url");
const toVector = (v: number[]) => `[${v.join(",")}]`;

interface CardRow {
  id: string;
  front: string;
  back: string;
  topic: string;
  kind: string;
  source_page: number;
  position: number;
}

const toCard = (r: CardRow): Card => ({
  id: r.id,
  front: r.front,
  back: r.back,
  topic: r.topic,
  kind: r.kind as CardKind,
  sourcePage: r.source_page,
  position: r.position,
});

export async function createDeck(input: { title: string; pageCount: number; editToken: string; promptVersions: object }): Promise<string> {
  const { data, error } = await db()
    .from("decks")
    .insert({ title: input.title, page_count: input.pageCount, edit_token_hash: sha256(input.editToken), prompt_versions: input.promptVersions, expires_at: freshExpiry() })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function deleteDeck(id: string) {
  await db().from("decks").delete().eq("id", id);
}

export async function setDeckModel(id: string, model: string) {
  await db().from("decks").update({ model }).eq("id", id);
}

export async function insertChunks(deckId: string, chunks: Chunk[], embeddings: number[][]) {
  const rows = chunks.map((c, i) => ({ deck_id: deckId, page: c.page, content: c.content, embedding: toVector(embeddings[i]) }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db().from("chunks").insert(rows.slice(i, i + 200));
    if (error) throw error;
  }
}

export async function matchChunks(deckId: string, embedding: number[], count = 4): Promise<(Chunk & { similarity: number })[]> {
  const { data, error } = await db().rpc("match_chunks", { query_embedding: toVector(embedding), p_deck_id: deckId, match_count: count });
  if (error) throw error;
  return (data as { page: number; content: string; similarity: number }[]).map((r) => ({ page: r.page, content: r.content, similarity: r.similarity }));
}

export type NewCard = Omit<Card, "id"> & { importance?: number | null };

/** PostgREST's errors for a column that doesn't exist (yet), when writing and when reading. */
const isMissingColumn = (error: { code?: string }) => error.code === "PGRST204" || error.code === "42703";

export async function insertCards(deckId: string, cards: NewCard[]) {
  const rows = cards.map((c) => ({ deck_id: deckId, front: c.front, back: c.back, topic: c.topic, kind: c.kind, source_page: c.sourcePage, position: c.position }));
  let { error } = await db().from("cards").insert(rows.map((r, i) => ({ ...r, importance: cards[i].importance ?? null })));
  // The 20261223000000_card_importance migration may not have run yet: save the cards without it.
  if (error && isMissingColumn(error)) ({ error } = await db().from("cards").insert(rows));
  if (error) throw error;
}

/** Importance (1-5) by card id. Cards made before it was stored are left out. */
export async function getImportance(deckId: string): Promise<Map<string, number>> {
  const { data, error } = await db().from("cards").select("id,importance").eq("deck_id", deckId);
  if (error && isMissingColumn(error)) return new Map();
  if (error) throw error;
  return new Map((data as { id: string; importance: number | null }[]).flatMap((r) => (r.importance == null ? [] : [[r.id, r.importance] as const])));
}

export async function getDeck(id: string): Promise<Deck | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: deck, error } = await db().from("decks").select("id,title,page_count,created_at,expires_at,is_example").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!deck || (deck.expires_at && new Date(deck.expires_at) < new Date())) return null;
  const { data: cards, error: cErr } = await db().from("cards").select("id,front,back,topic,kind,source_page,position").eq("deck_id", id).order("position");
  if (cErr) throw cErr;
  return {
    id: deck.id,
    title: deck.title,
    pageCount: deck.page_count,
    createdAt: deck.created_at,
    expiresAt: deck.expires_at,
    isExample: deck.is_example,
    cards: (cards as CardRow[]).map(toCard),
  };
}

/** Extend a live deck that is getting old. Returns its expiry, or null if there is no such deck. */
export async function touchDeck(id: string): Promise<{ expiresAt: string | null } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const now = Date.now();
  // One conditional update: expired decks stay expired, and decks that never expire (null) don't match.
  const { error } = await db()
    .from("decks")
    .update({ expires_at: freshExpiry(now) })
    .eq("id", id)
    .gt("expires_at", new Date(now).toISOString())
    .lt("expires_at", daysAfter(now, EXTEND_BELOW_DAYS));
  if (error) throw error;
  const { data, error: readError } = await db().from("decks").select("expires_at").eq("id", id).maybeSingle();
  if (readError) throw readError;
  if (!data || (data.expires_at && new Date(data.expires_at).getTime() <= now)) return null;
  return { expiresAt: data.expires_at };
}

export async function verifyEditToken(deckId: string, token: string | null): Promise<boolean> {
  if (!token || !/^[0-9a-f-]{36}$/i.test(deckId)) return false;
  const { data } = await db().from("decks").select("edit_token_hash,expires_at").eq("id", deckId).maybeSingle();
  if (!data?.edit_token_hash) return false;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return false;
  return data.edit_token_hash === sha256(token);
}

export async function getCard(deckId: string, cardId: string): Promise<Card | null> {
  const { data } = await db().from("cards").select("id,front,back,topic,kind,source_page,position").eq("deck_id", deckId).eq("id", cardId).maybeSingle();
  return data ? toCard(data as CardRow) : null;
}

export async function updateCard(deckId: string, cardId: string, patch: Partial<Pick<Card, "front" | "back" | "topic" | "kind" | "sourcePage">>): Promise<Card | null> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.front !== undefined) row.front = patch.front;
  if (patch.back !== undefined) row.back = patch.back;
  if (patch.topic !== undefined) row.topic = patch.topic;
  if (patch.kind !== undefined) row.kind = patch.kind;
  if (patch.sourcePage !== undefined) row.source_page = patch.sourcePage;
  const { data, error } = await db().from("cards").update(row).eq("deck_id", deckId).eq("id", cardId).select("id,front,back,topic,kind,source_page,position").maybeSingle();
  if (error) throw error;
  return data ? toCard(data as CardRow) : null;
}

/** Room for a full combined deck (150) plus cards added by hand. */
export const MAX_DECK_CARDS = 200;

/** Add a hand-written card to the end of a deck. Null if the deck is full. */
export async function addCard(deckId: string, card: Pick<Card, "front" | "back" | "topic">): Promise<Card | null> {
  const { data: existing, error } = await db().from("cards").select("position").eq("deck_id", deckId);
  if (error) throw error;
  const positions = (existing as { position: number }[]).map((c) => c.position);
  if (positions.length >= MAX_DECK_CARDS) return null;
  const { data, error: insertError } = await db()
    .from("cards")
    .insert({ deck_id: deckId, ...card, kind: "definition", source_page: ADDED_BY_HAND, position: Math.max(-1, ...positions) + 1 })
    .select("id,front,back,topic,kind,source_page,position")
    .single();
  if (insertError) throw insertError;
  return toCard(data as CardRow);
}

export async function removeCard(deckId: string, cardId: string): Promise<void> {
  const { error } = await db().from("cards").delete().eq("deck_id", deckId).eq("id", cardId);
  if (error) throw error;
}

/** Atomically bump the per-deck regeneration counter; false once over the cap. */
export async function consumeRegeneration(deckId: string, cap = 40): Promise<boolean> {
  const { data } = await db().from("decks").select("regen_count").eq("id", deckId).single();
  const current = (data?.regen_count as number | undefined) ?? 0;
  if (current >= cap) return false;
  const { data: updated } = await db().from("decks").update({ regen_count: current + 1 }).eq("id", deckId).eq("regen_count", current).select("id");
  return Boolean(updated?.length);
}

// ---------------------------------------------------------------- rate limit
/** Salted hash for rate-limit keys (IP addresses, device ids), so neither is stored in the clear. */
export function hashIp(ip: string): string {
  // Salt defaults to a hash of the service-role key, which is already secret.
  const salt = process.env.RATE_LIMIT_SALT || sha256(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "slidecram");
  return sha256(`${salt}:${ip}`);
}

export async function consumeRateLimit(ipHash: string, limit: number): Promise<boolean> {
  const { data, error } = await db().rpc("consume_rate_limit", { p_ip_hash: ipHash, p_limit: limit });
  if (error) throw error;
  return data === true;
}

export async function refundRateLimit(ipHash: string) {
  await db().rpc("refund_rate_limit", { p_ip_hash: ipHash });
}

export async function deleteExpired() {
  await db().rpc("delete_expired");
}

// ---------------------------------------------------------------- merging decks
/** Raw chunk rows (embedding kept in pgvector's text form so it can be copied as-is). */
export async function getChunkRows(deckId: string): Promise<{ page: number; content: string; embedding: string }[]> {
  const { data, error } = await db().from("chunks").select("page,content,embedding").eq("deck_id", deckId).order("id");
  if (error) throw error;
  return data as { page: number; content: string; embedding: string }[];
}

/** Chunk text only, in slide order. */
export async function getChunkTexts(deckId: string): Promise<string[]> {
  const { data, error } = await db().from("chunks").select("content").eq("deck_id", deckId).order("id");
  if (error) throw error;
  return (data as { content: string }[]).map((r) => r.content);
}

export async function insertChunkRows(deckId: string, rows: { page: number; content: string; embedding: string }[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db()
      .from("chunks")
      .insert(rows.slice(i, i + 200).map((r) => ({ ...r, deck_id: deckId })));
    if (error) throw error;
  }
}
