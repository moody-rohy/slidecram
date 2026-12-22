// Stand-ins for Supabase (PostgREST) and the Gemini API, so the browser test
// needs no keys, no network and no database. In memory; anything unexpected is a 500.
import { randomUUID } from "node:crypto";
import http from "node:http";

const SUPABASE_PORT = Number(process.env.SUPABASE_PORT);
const GEMINI_PORT = Number(process.env.GEMINI_PORT);

const readJson = async (req) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : null;
};

function serve(port, handle) {
  http
    .createServer(async (req, res) => {
      res.setHeader("content-type", "application/json");
      try {
        const { status = 200, body } = await handle(req, new URL(req.url, "http://fake"));
        res.statusCode = status;
        res.end(body === undefined ? undefined : JSON.stringify(body));
      } catch (err) {
        console.error(`fake on ${port}:`, req.method, req.url, err.message);
        res.statusCode = 500;
        res.end(JSON.stringify({ message: err.message }));
      }
    })
    .listen(port, "127.0.0.1");
}

// ------------------------------------------------------------ Supabase
const tables = { decks: [], cards: [], chunks: [] };
const defaults = {
  decks: () => ({ id: randomUUID(), created_at: new Date().toISOString(), is_example: false }),
  cards: () => ({ id: randomUUID() }),
  chunks: () => ({ id: tables.chunks.length + 1 }),
};
const compare = { eq: (a, b) => String(a) === b, gt: (a, b) => a !== null && a > b, lt: (a, b) => a !== null && a < b };

serve(SUPABASE_PORT, async (req, url) => {
  if (url.pathname === "/") return { body: "ready" };
  const name = url.pathname.split("/").pop();
  const body = await readJson(req);
  if (url.pathname.includes("/rpc/")) {
    if (name === "consume_rate_limit") return { body: true };
    if (name === "delete_expired") return { body: 0 };
    if (name === "match_chunks") return { body: tables.chunks.filter((c) => c.deck_id === body.p_deck_id).slice(0, body.match_count).map((c) => ({ ...c, similarity: 0.9 })) };
    throw new Error("unknown function");
  }
  const table = tables[name];
  if (!table) throw new Error("unknown table");

  if (req.method === "POST") {
    const rows = [body].flat().map((row) => ({ ...defaults[name](), ...row }));
    table.push(...rows);
    return { status: 201, body: one(req) ? rows[0] : rows };
  }
  const filters = [...url.searchParams].filter(([key]) => !["select", "order", "limit"].includes(key));
  const rows = table.filter((row) =>
    filters.every(([key, value]) => {
      const [, op, wanted] = value.match(/^(eq|gt|lt)\.(.*)$/) ?? [];
      if (!op) throw new Error(`unknown filter ${key}=${value}`);
      return compare[op](row[key], wanted);
    }),
  );
  if (req.method === "PATCH") for (const row of rows) Object.assign(row, body);
  else if (req.method === "DELETE") tables[name] = table.filter((row) => !rows.includes(row));
  else if (req.method !== "GET") throw new Error("unknown method");
  if (!one(req)) return { body: rows };
  return rows.length === 1 ? { body: rows[0] } : { status: 406, body: { code: "PGRST116", details: `The result contains ${rows.length} rows`, message: "" } };
});
const one = (req) => (req.headers.accept ?? "").includes("vnd.pgrst.object");

// -------------------------------------------------------------- Gemini
const CONCEPTS = ["Stack", "Queue", "Linked list", "Hash table", "Binary tree"];

/** A different, stable vector per text, so nothing is mistaken for a duplicate. */
function vector(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return Array.from({ length: 768 }, () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 2 ** 32 - 0.5;
  });
}

serve(GEMINI_PORT, async (req, url) => {
  if (url.pathname === "/") return { body: "ready" };
  const body = await readJson(req);
  if (url.pathname.endsWith("mbedContents")) return { body: { embeddings: body.requests.map((r) => ({ values: vector(JSON.stringify(r.content)) })) } };
  if (!url.pathname.endsWith(":generateContent")) throw new Error("unknown Gemini call");

  const answer = (json) => ({ body: { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(json) }] } }] } });
  if (JSON.stringify(body.generationConfig).includes('"importance"'))
    return answer({ concepts: CONCEPTS.map((name, i) => ({ name, type: "definition", topic: "Structures", importance: 5 - i, pages: [4] })) });
  const slide = Number(JSON.stringify(body.contents).match(/\[Slide (\d+)\]/)[1]);
  return answer({ results: CONCEPTS.map((name, id) => ({ concept_id: id, cards: [{ front: name, back: `What a ${name.toLowerCase()} does`, kind: "definition", source_slide: slide }] })) });
});
