/**
 * Paraspara Dīkṣā data layer.
 *
 * One async SQL interface with two drivers:
 *  - local development: Node's built-in `node:sqlite` on `.data/studyai.db`
 *  - production: libSQL / Turso when TURSO_DATABASE_URL is set
 *
 * Every call site awaits all/get/run/tx, so moving the database off the
 * serverless disk needed no SQL changes.
 */
import { DatabaseSync } from "node:sqlite";
import { createClient, type Client, type Transaction } from "@libsql/client";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const REMOTE_URL = process.env.TURSO_DATABASE_URL || "";
const REMOTE_TOKEN = process.env.TURSO_AUTH_TOKEN || undefined;

// Vercel's filesystem is read-only except /tmp, so a Vercel deploy defaults to
// /tmp (ephemeral) for uploads. The database itself lives in Turso when
// TURSO_DATABASE_URL is set - see docs/DEPLOY.md.
export const DATA_DIR = path.resolve(process.cwd(), process.env.STUDYAI_DATA_DIR || (process.env.VERCEL ? "/tmp/studyai" : ".data"));
export const DB_PATH = path.resolve(
  process.cwd(),
  process.env.STUDYAI_DB_PATH || path.join(DATA_DIR, "studyai.db"),
);
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const globalRef = globalThis as unknown as {
  __studyaiLocal?: DatabaseSync;
  __studyaiRemote?: Client;
  __studyaiSchema?: Promise<void>;
};

function localDb(): DatabaseSync {
  if (globalRef.__studyaiLocal) return globalRef.__studyaiLocal;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const database = new DatabaseSync(DB_PATH);
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA busy_timeout = 5000;");
  database.exec(SCHEMA);
  globalRef.__studyaiLocal = database;
  return database;
}

function remoteDb(): Client {
  if (globalRef.__studyaiRemote) return globalRef.__studyaiRemote;
  globalRef.__studyaiRemote = createClient({ url: REMOTE_URL, authToken: REMOTE_TOKEN });
  return globalRef.__studyaiRemote;
}

/** Creates the tables once per process. The local file does it when opened. */
export function ready(): Promise<void> {
  if (!REMOTE_URL) {
    localDb();
    return Promise.resolve();
  }
  if (!globalRef.__studyaiSchema) {
    globalRef.__studyaiSchema = remoteDb().executeMultiple(SCHEMA).then(() => undefined);
  }
  return globalRef.__studyaiSchema;
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Student',
  email TEXT UNIQUE,
  phone TEXT,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'student',
  language TEXT NOT NULL DEFAULT 'en',
  plan TEXT NOT NULL DEFAULT 'free',
  is_guest INTEGER NOT NULL DEFAULT 0,
  onboarded INTEGER NOT NULL DEFAULT 0,
  daily_ai_used INTEGER NOT NULL DEFAULT 0,
  daily_ai_day TEXT,
  settings TEXT NOT NULL DEFAULT '{}',
  mentor_token TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS otps (
  phone TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS exam_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  exam_name TEXT NOT NULL,
  paper TEXT,
  exam_date TEXT,
  daily_hours REAL NOT NULL DEFAULT 3,
  language TEXT NOT NULL DEFAULT 'en',
  target_year INTEGER,
  strong_subjects TEXT NOT NULL DEFAULT '[]',
  weak_subjects TEXT NOT NULL DEFAULT '[]',
  level TEXT NOT NULL DEFAULT 'beginner',
  diagnostic_score REAL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',
  source_url TEXT,
  file_path TEXT,
  subject TEXT,
  topics TEXT NOT NULL DEFAULT '[]',
  folder TEXT NOT NULL DEFAULT 'General',
  status TEXT NOT NULL DEFAULT 'processing',
  progress INTEGER NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL DEFAULT '',
  generated TEXT NOT NULL DEFAULT '{}',
  offline INTEGER NOT NULL DEFAULT 0,
  bookmarked INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chunks (
  id TEXT PRIMARY KEY,
  material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  page INTEGER NOT NULL DEFAULT 1,
  heading TEXT,
  text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS flashcards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id TEXT,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'basic',
  tags TEXT NOT NULL DEFAULT '[]',
  source_ref TEXT,
  image_url TEXT,
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days REAL NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL,
  last_review TEXT,
  state TEXT NOT NULL DEFAULT 'new',
  leech INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS card_reviews (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  prev_interval REAL,
  next_interval REAL,
  elapsed_ms INTEGER
);
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  paper TEXT NOT NULL,
  pool TEXT NOT NULL,
  year INTEGER,
  shift TEXT,
  qno INTEGER,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  type TEXT NOT NULL DEFAULT 'mcq',
  stem TEXT NOT NULL,
  options TEXT NOT NULL DEFAULT '[]',
  answer TEXT NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  source_ref TEXT NOT NULL DEFAULT '',
  is_pyq INTEGER NOT NULL DEFAULT 0,
  needs_review INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  tags TEXT NOT NULL DEFAULT '[]',
  language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id TEXT,
  title TEXT NOT NULL,
  topic TEXT,
  mode TEXT NOT NULL DEFAULT 'practice',
  difficulty TEXT NOT NULL DEFAULT 'mixed',
  timer_min INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'material',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quiz_questions (
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  PRIMARY KEY (quiz_id, question_id)
);
CREATE TABLE IF NOT EXISTS mock_tests (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  exam_id TEXT NOT NULL,
  exam_name TEXT NOT NULL,
  paper TEXT NOT NULL,
  title TEXT NOT NULL,
  size INTEGER NOT NULL,
  duration_min INTEGER NOT NULL,
  negative REAL NOT NULL DEFAULT 0,
  max_marks REAL NOT NULL,
  format TEXT NOT NULL DEFAULT 'quick',
  filter_json TEXT NOT NULL DEFAULT '{}',
  question_ids TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'quiz',
  quiz_id TEXT,
  mock_test_id TEXT,
  exam_id TEXT,
  exam_name TEXT,
  paper TEXT,
  title TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  submitted_at TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  max_score REAL NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  negative REAL NOT NULL DEFAULT 0,
  accuracy REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress',
  answers TEXT NOT NULL DEFAULT '{}',
  meta TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS attempt_answers (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  chosen TEXT,
  correct INTEGER NOT NULL DEFAULT 0,
  time_ms INTEGER NOT NULL DEFAULT 0,
  marked INTEGER NOT NULL DEFAULT 0,
  topic TEXT,
  subject TEXT,
  difficulty TEXT
);
CREATE TABLE IF NOT EXISTS study_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_profile_id TEXT,
  start_date TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  hours_per_day REAL NOT NULL DEFAULT 3,
  version INTEGER NOT NULL DEFAULT 1,
  auto_replanned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_items (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  slot TEXT NOT NULL DEFAULT 'study',
  kind TEXT NOT NULL DEFAULT 'study',
  title TEXT NOT NULL,
  subject TEXT,
  topic TEXT,
  minutes INTEGER NOT NULL DEFAULT 45,
  status TEXT NOT NULL DEFAULT 'pending',
  ref_id TEXT,
  order_idx INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS mistakes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  attempt_id TEXT,
  reason TEXT NOT NULL DEFAULT 'concept',
  note TEXT,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS topic_mastery (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  accuracy REAL NOT NULL DEFAULT 0,
  avg_time_ms INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT,
  UNIQUE(user_id, subject, topic)
);
CREATE TABLE IF NOT EXISTS syllabus_topics (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  weight INTEGER NOT NULL DEFAULT 1,
  pyq_count_5y INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_started',
  notes TEXT,
  order_idx INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_syllabus (
  user_id TEXT NOT NULL,
  syllabus_topic_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, syllabus_topic_id)
);
CREATE TABLE IF NOT EXISTS streaks (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current INTEGER NOT NULL DEFAULT 0,
  longest INTEGER NOT NULL DEFAULT 1,
  last_active TEXT,
  xp INTEGER NOT NULL DEFAULT 0,
  weekly_goal INTEGER NOT NULL DEFAULT 5
);
CREATE TABLE IF NOT EXISTS study_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'focus',
  started_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  expires_at TEXT
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  question_id TEXT,
  material_id TEXT,
  reason TEXT NOT NULL,
  detail TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS discussions (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS writing_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exam_id TEXT,
  prompt TEXT NOT NULL,
  directive TEXT,
  limit_words INTEGER NOT NULL DEFAULT 150,
  text TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  overall REAL NOT NULL DEFAULT 0,
  feedback TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  kind TEXT NOT NULL DEFAULT 'info',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS current_affairs (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  exam_relevance TEXT,
  questions TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS cutoffs (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  year INTEGER NOT NULL,
  category TEXT NOT NULL,
  cutoff REAL NOT NULL,
  vacancies INTEGER,
  source_url TEXT,
  note TEXT
);
CREATE TABLE IF NOT EXISTS tricks (
  id TEXT PRIMARY KEY,
  pool TEXT NOT NULL,
  title TEXT NOT NULL,
  formula TEXT NOT NULL,
  example TEXT,
  tags TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS flags (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seed_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_questions_pool ON questions(pool, published);
CREATE INDEX IF NOT EXISTS idx_chunks_material ON chunks(material_id, idx);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_plan_user ON plan_items(user_id, date);
CREATE INDEX IF NOT EXISTS idx_cards_due ON flashcards(user_id, due);
`;

/* ------------------------------ execution ------------------------------ */

type Executor = { kind: "local"; db: DatabaseSync } | { kind: "remote"; tx: Transaction };
const txStore = new AsyncLocalStorage<Executor>();

async function exec(
  sql: string,
  args: any[],
): Promise<{ rows: any[]; changes: number; lastInsertRowid: number | bigint }> {
  const scoped = txStore.getStore();
  if (REMOTE_URL) {
    await ready();
    const target = scoped?.kind === "remote" ? scoped.tx : remoteDb();
    const rs = await target.execute({ sql, args });
    return { rows: rs.rows as any[], changes: rs.rowsAffected, lastInsertRowid: rs.lastInsertRowid ?? 0 };
  }
  const database = scoped?.kind === "local" ? scoped.db : localDb();
  const stmt = database.prepare(sql);
  if (/^\s*(select|with|pragma|explain|values)\b/i.test(sql)) {
    return { rows: stmt.all(...args) as any[], changes: 0, lastInsertRowid: 0 };
  }
  const info = stmt.run(...args);
  return { rows: [], changes: Number(info.changes), lastInsertRowid: info.lastInsertRowid };
}

/* ------------------------------ helpers ------------------------------ */

export type Row = Record<string, any>;

export function uid(prefix = ""): string {
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  return prefix ? `${prefix}_${id}` : id;
}

export const now = () => new Date().toISOString();
export const today = (d: Date = new Date()) => d.toISOString().slice(0, 10);

export function addDays(dateStr: string | Date, days: number): string {
  const d = typeof dateStr === "string" ? new Date(dateStr + (dateStr.length === 10 ? "T00:00:00Z" : "")) : new Date(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}
export function addDaysDate(dateStr: string, days: number): string {
  return addDays(dateStr, days).slice(0, 10);
}

function norm(params: unknown[]): any[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    if (p instanceof Date) return p.toISOString();
    return p as any;
  });
}

export async function all<T = Row>(sql: string, ...params: unknown[]): Promise<T[]> {
  return (await exec(sql, norm(params))).rows as T[];
}
export async function get<T = Row>(sql: string, ...params: unknown[]): Promise<T | undefined> {
  return (await all<T>(sql, ...params))[0];
}
export async function run(sql: string, ...params: unknown[]) {
  return exec(sql, norm(params));
}

export async function tx<T>(fn: () => T | Promise<T>): Promise<T> {
  await ready();
  if (REMOTE_URL) {
    const t = await remoteDb().transaction("write");
    return txStore.run({ kind: "remote", tx: t }, async () => {
      try {
        const out = await fn();
        await t.commit();
        return out;
      } catch (err) {
        try { await t.rollback(); } catch {}
        throw err;
      }
    });
  }
  // A dedicated connection keeps this transaction isolated from other requests.
  const conn = new DatabaseSync(DB_PATH);
  conn.exec("PRAGMA foreign_keys = ON;");
  conn.exec("PRAGMA busy_timeout = 5000;");
  conn.exec("BEGIN");
  try {
    const out = await txStore.run({ kind: "local", db: conn }, fn);
    conn.exec("COMMIT");
    return out;
  } catch (err) {
    try { conn.exec("ROLLBACK"); } catch {}
    throw err;
  } finally {
    conn.close();
  }
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}
export const toJson = (v: unknown) => JSON.stringify(v ?? null);

export async function setFlag(key: string, value: string) {
  await run("INSERT INTO flags(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", key, value);
}
export async function getFlag(key: string, fallback = ""): Promise<string> {
  return (await get<{ value: string }>("SELECT value FROM flags WHERE key=?", key))?.value ?? fallback;
}
