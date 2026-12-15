#!/usr/bin/env node
/**
 * Copy the local SQLite database (.data/studyai.db) into the Turso/libSQL
 * database configured in .env.turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN).
 *
 * Safe to re-run: schema uses IF NOT EXISTS and rows use INSERT OR REPLACE.
 * Deleted rows are not removed remotely - it is a mirror, not a reset.
 *
 *   npm run db:push
 */
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@libsql/client";
import fs from "node:fs";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}

loadEnv(".env.turso");
const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error("TURSO_DATABASE_URL is missing. Put it in .env.turso or the environment.");
  process.exit(1);
}
if (!fs.existsSync(".data/studyai.db")) {
  console.error("No .data/studyai.db - start the app once locally first.");
  process.exit(1);
}

const local = new DatabaseSync(".data/studyai.db");
const remote = createClient({ url, authToken });

const quote = (name) => `"${name.replace(/"/g, '""')}"`;

console.log(`Pushing ${url.replace(/\/\/.*@/, "//")}…`);

// 1. Schema straight from the local database, tables before indexes.
const schema = local
  .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END")
  .all();
for (const row of schema) {
  try {
    await remote.execute(row.sql);
  } catch (err) {
    if (!/already exists/i.test(err.message)) throw err;
  }
}

// 2. Table order: parents before children (foreign keys).
const tables = local
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
  .all()
  .map((r) => r.name);
const deps = new Map();
for (const t of tables) {
  const refs = local.prepare(`PRAGMA foreign_key_list(${quote(t)})`).all().map((r) => r.table).filter((r) => r !== t && tables.includes(r));
  deps.set(t, [...new Set(refs)]);
}
const ordered = [];
const seen = new Set();
while (ordered.length < tables.length) {
  const next = tables.find((t) => !seen.has(t) && deps.get(t).every((d) => seen.has(d)));
  if (!next) {
    // Circular references: append the rest in declaration order.
    for (const t of tables) if (!seen.has(t)) { ordered.push(t); seen.add(t); }
    break;
  }
  ordered.push(next);
  seen.add(next);
}

// 3. Rows in batches.
let total = 0;
for (const table of ordered) {
  const cols = local.prepare(`PRAGMA table_info(${quote(table)})`).all().map((c) => c.name);
  const rows = local.prepare(`SELECT * FROM ${quote(table)}`).all();
  if (rows.length) {
    const sql = `INSERT OR REPLACE INTO ${quote(table)}(${cols.map(quote).join(",")}) VALUES(${cols.map(() => "?").join(",")})`;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      await remote.batch(chunk.map((r) => ({ sql, args: cols.map((c) => r[c] ?? null) })), "write");
    }
  }
  total += rows.length;
  console.log(`  ${table.padEnd(22)} ${rows.length}`);
}

// 4. Verify counts.
let bad = 0;
for (const table of tables) {
  const l = local.prepare(`SELECT COUNT(*) AS n FROM ${quote(table)}`).get().n;
  const r = (await remote.execute(`SELECT COUNT(*) AS n FROM ${quote(table)}`)).rows[0].n;
  if (Number(l) !== Number(r)) {
    bad++;
    console.error(`MISMATCH ${table}: local ${l}, remote ${r}`);
  }
}
local.close();
console.log(bad ? `${bad} table(s) do not match.` : `Done: ${total} rows copied, every table matches.`);
process.exit(bad ? 1 : 0);
