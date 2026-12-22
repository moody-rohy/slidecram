/**
 * A tiny in-memory stand-in for the parts of supabase-js that lib/db uses on
 * the decks and cards tables and the rate-limit functions. Good enough to test our own logic, not Postgres.
 */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export const tables: Record<string, Row[]> = { decks: [], cards: [] };
let nextId = 1;

export function resetTables() {
  for (const name of Object.keys(tables)) tables[name] = [];
  counters.clear();
}

/** Same job as the delete_expired() SQL function. */
export function deleteExpiredRows(now = Date.now()) {
  tables.decks = tables.decks.filter((d) => d.expires_at === null || Date.parse(d.expires_at as string) >= now);
}

const DAY = 24 * 3600 * 1000;
// The column default from the first migration. Code deployed before the A1 migration still meets this.
const deckDefaults = () => ({ is_example: false, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * DAY).toISOString() });

class Query implements PromiseLike<{ data: unknown; error: null }> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" | "delete" = "select";
  private values: Row = {};
  private one = false;
  constructor(private table: string) {}

  select() {
    return this;
  }
  insert(values: Row) {
    this.op = "insert";
    this.values = values;
    return this;
  }
  update(values: Row) {
    this.op = "update";
    this.values = values;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  // Like SQL, comparisons with null are never true.
  gt(col: string, v: string) {
    this.filters.push((r) => r[col] !== null && Date.parse(r[col] as string) > Date.parse(v));
    return this;
  }
  lt(col: string, v: string) {
    this.filters.push((r) => r[col] !== null && Date.parse(r[col] as string) < Date.parse(v));
    return this;
  }
  order() {
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }

  private run(): Row[] {
    if (this.op === "insert") {
      const id = `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
      const row = { id, ...(this.table === "decks" ? deckDefaults() : {}), ...this.values };
      tables[this.table].push(row);
      return [row];
    }
    const hits = tables[this.table].filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") hits.forEach((r) => Object.assign(r, this.values));
    if (this.op === "delete") tables[this.table] = tables[this.table].filter((r) => !hits.includes(r));
    return hits;
  }

  then<A, B>(ok?: ((v: { data: unknown; error: null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    const rows = this.run().map((r) => ({ ...r }));
    return Promise.resolve({ data: this.one ? (rows[0] ?? null) : rows, error: null }).then(ok, bad);
  }
}

/** Daily counters by key, behaving like the rate-limit SQL functions (which count rejected tries too). */
export const counters = new Map<string, number>();

async function rpc(name: string, args: { p_ip_hash?: string; p_limit?: number } = {}) {
  const key = args.p_ip_hash ?? "";
  if (name === "consume_rate_limit") {
    counters.set(key, (counters.get(key) ?? 0) + 1);
    return { data: counters.get(key)! <= args.p_limit!, error: null };
  }
  if (name === "refund_rate_limit" && counters.has(key)) counters.set(key, Math.max(0, counters.get(key)! - 1));
  return { data: null, error: null };
}

export const createClient = () => ({ from: (table: string) => new Query(table), rpc });
