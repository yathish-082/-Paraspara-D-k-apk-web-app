#!/usr/bin/env node
/**
 * Developer SQL console for the local SQLite database.
 *
 *   npm run db                                  interactive shell
 *   npm run db -- "SELECT * FROM users LIMIT 5"   one query
 *   npm run db -- ".tables"                      list tables
 *   npm run db -- ".schema users"                show one table's schema
 *   npm run db -- ".schema"                      show everything
 *
 * Reads and writes both work. For schema changes (ALTER/DROP), stop the dev
 * server first and copy .data/studyai.db somewhere safe.
 */
import { DatabaseSync } from "node:sqlite";
import readline from "node:readline";
import path from "node:path";
import fs from "node:fs";

const file = process.env.STUDYAI_DB_PATH ?? path.join(".data", "studyai.db");
if (!fs.existsSync(file)) {
  console.error(`No database at ${file}. Start the app once (npm run dev) so it seeds itself, then retry.`);
  process.exit(1);
}

const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");

const tables = () =>
  db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map((r) => r.name);

function schema(arg) {
  if (arg) {
    const row = db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(arg);
    console.log(row?.sql ? row.sql + ";" : `No table or index named ${arg}.`);
    return;
  }
  const rows = db.prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type, name").all();
  console.log(rows.map((r) => r.sql + ";").join("\n\n"));
}

function runSql(input) {
  const sql = input.trim().replace(/;$/, "");
  if (!sql) return;
  if (sql === ".tables") return void console.log(tables().join("  "));
  if (sql === ".schema" || sql.startsWith(".schema ")) return schema(sql.slice(8).trim());

  try {
    const stmt = db.prepare(sql);
    if (/^\s*(select|with|pragma|explain|values)\b/i.test(sql)) {
      const rows = stmt.all();
      if (!rows.length) return void console.log("(no rows)");
      console.table(rows);
      console.log(`${rows.length} row${rows.length === 1 ? "" : "s"}`);
    } else {
      const info = stmt.run();
      console.log(`done · ${info.changes} row${info.changes === 1 ? "" : "s"} changed`);
    }
  } catch (err) {
    console.error(`SQL error: ${err.message}`);
  }
}

const inline = process.argv.slice(2).join(" ").trim();
if (inline) {
  runSql(inline);
  db.close();
  process.exit(0);
}

console.log(`StudyAI database · ${path.resolve(file)}`);
console.log(`Tables: ${tables().join(", ")}`);
console.log("Type SQL, or .tables / .schema [table]. .quit to exit.\n");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "sqlite> " });
rl.on("line", (line) => {
  const text = line.trim();
  if (text === ".quit" || text === ".exit") return rl.close();
  runSql(text);
  rl.prompt();
});
rl.on("close", () => {
  db.close();
  console.log("bye");
});
rl.prompt();
