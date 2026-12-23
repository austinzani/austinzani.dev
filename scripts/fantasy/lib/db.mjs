import { createClient } from "@supabase/supabase-js";

/**
 * Nothing is written unless --write is passed, and nothing but a local
 * database is touched unless --production is passed too.
 */
export function connect(argv) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  const local = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  if (!local && !argv.includes("--production")) throw new Error(`${new URL(url).hostname} is not local. Pass --production if you mean it.`);
  const write = argv.includes("--write");
  console.log(`${local ? "Local" : "PRODUCTION"} database, ${write ? "writing" : "dry run (pass --write to save)"}`);
  return { db: createClient(url, key, { auth: { persistSession: false } }), write, local };
}

const check = (what, { data, error }) => {
  if (error) throw new Error(`${what}: ${error.message}${error.details ? ` (${error.details})` : ""}`);
  return data;
};
export { check };

export async function readAll(db, table, columns = "*", filter = (q) => q, order = "id") {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let q = filter(db.from(table).select(columns));
    for (const column of order.split(",")) q = q.order(column);
    const page = check(`reading ${table}`, await q.range(from, from + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export async function insertAll(db, table, rows, columns) {
  const out = [];
  for (let i = 0; i < rows.length; i += 1000) {
    const q = db.from(table).insert(rows.slice(i, i + 1000));
    out.push(...(check(`saving ${table}`, await (columns ? q.select(columns) : q)) ?? []));
  }
  return out;
}

export async function upsertAll(db, table, rows, onConflict, columns) {
  const out = [];
  for (let i = 0; i < rows.length; i += 1000) {
    const q = db.from(table).upsert(rows.slice(i, i + 1000), { onConflict });
    out.push(...(check(`saving ${table}`, await (columns ? q.select(columns) : q)) ?? []));
  }
  return out;
}

export async function deleteWhere(db, table, filter) {
  check(`clearing ${table}`, await filter(db.from(table).delete()));
}

/** Adds up everyone's season points and finishes again. Run after saving stats, lineups, seasons or players. */
export async function refreshStats(db) {
  check("refreshing season finishes", await db.rpc("refresh_fantasy_stats"));
}
