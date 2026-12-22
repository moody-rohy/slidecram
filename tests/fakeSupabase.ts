/**
 * A tiny in-memory stand-in for the parts of supabase-js that lib/db uses on
 * the decks and cards tables and the rate-limit functions. Good enough to test our own logic, not Postgres.
 */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export const tables: Record<string, Row[]> = { decks: [], cards: [], chunks: [] };
/** Columns to pretend the live database does not have yet (a migration that has not run). */
export const missingColumns = new Set<string>();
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

type Result = { data: unknown; error: { code: string; message: string } | null };

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" | "delete" = "select";
  private values: Row | Row[] = {};
  private columns = "";
  private one = false;
  constructor(private table: string) {}

  select(columns = "*") {
    this.columns = columns;
    return this;
  }
  insert(values: Row | Row[]) {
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
      const rows = [this.values].flat().map((v) => ({ id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`, ...(this.table === "decks" ? deckDefaults() : {}), ...v }));
      tables[this.table].push(...rows);
      return rows;
    }
    const hits = tables[this.table].filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") hits.forEach((r) => Object.assign(r, this.values));
    if (this.op === "delete") tables[this.table] = tables[this.table].filter((r) => !hits.includes(r));
    return hits;
  }

  /** The errors PostgREST gives for an unknown column: one code when writing, another when reading. */
  private missing(): Result | null {
    for (const col of missingColumns) {
      if (this.op === "insert" && [this.values].flat().some((v) => col in v)) return { data: null, error: { code: "PGRST204", message: `Could not find the '${col}' column` } };
      if (this.op === "select" && this.columns.split(",").includes(col)) return { data: null, error: { code: "42703", message: `column ${col} does not exist` } };
    }
    return null;
  }

  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    const failed = this.missing();
    if (failed) return Promise.resolve(failed).then(ok, bad);
    const rows = this.run().map((r) => ({ ...r }));
    return Promise.resolve<Result>({ data: this.one ? (rows[0] ?? null) : rows, error: null }).then(ok, bad);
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
