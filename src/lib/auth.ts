/** Sessions, passwords, OTP simulation and guest mode. */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { all, get, now, parseJson, run, today, uid } from "./db";

export const SESSION_COOKIE = "studyai_session";
const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 30);

export type Role = "student" | "admin" | "owner";

export type User = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  language: string;
  plan: "free" | "pro";
  is_guest: number;
  onboarded: number;
  daily_ai_used: number;
  daily_ai_day: string | null;
  settings: string;
  mentor_token: string | null;
  created_at: string;
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    language: u.language,
    plan: u.plan,
    guest: Boolean(u.is_guest),
    onboarded: Boolean(u.onboarded),
    settings: parseJson<Record<string, any>>(u.settings, {}),
    mentorToken: u.mentor_token,
    createdAt: u.created_at,
  };
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await run("INSERT INTO sessions(id, user_id, created_at, expires_at) VALUES(?,?,?,?)", token, userId, now(), expires);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expires),
  });
  return token;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE id=?", token);
  jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    return null;
  }
  if (!token) return null;
  const row = await get<User & { expires_at: string }>(
    "SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id=?",
    token,
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await run("DELETE FROM sessions WHERE id=?", token);
    return null;
  }
  return row as User;
}

export class AuthError extends Error {
  status = 401;
  constructor(message = "Please sign in to continue.") {
    super(message);
  }
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new AuthError();
  return user;
}

export async function createUser(input: Partial<User> & { name?: string }): Promise<User> {
  const id = uid("usr");
  await run(
    `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, settings, mentor_token, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    input.name ?? "Student",
    input.email ?? null,
    input.phone ?? null,
    (input as any).password_hash ?? null,
    input.role ?? "student",
    input.language ?? "en",
    "free",
    input.is_guest ? 1 : 0,
    input.onboarded ? 1 : 0,
    input.settings ?? "{}",
    crypto.randomBytes(9).toString("hex"),
    now(),
  );
  await run("INSERT INTO streaks(user_id, current, longest, last_active, xp) VALUES(?,?,?,?,?)", id, 0, 0, null, 0);
  return (await get<User>("SELECT * FROM users WHERE id=?", id))!;
}

export async function findByEmail(email: string) {
  return await get<User & { password_hash: string | null }>("SELECT * FROM users WHERE lower(email)=?", email.toLowerCase());
}
export async function findByPhone(phone: string) {
  return await get<User & { password_hash: string | null }>("SELECT * FROM users WHERE phone=?", phone);
}

export async function issueOtp(phone: string): Promise<string> {
  const code = process.env.OTP_DEV_MODE === "false" ? String(crypto.randomInt(100000, 999999)) : "123456";
  const expires = new Date(Date.now() + 5 * 60000).toISOString();
  await run(
    "INSERT INTO otps(phone, code, expires_at, attempts) VALUES(?,?,?,0) ON CONFLICT(phone) DO UPDATE SET code=excluded.code, expires_at=excluded.expires_at, attempts=0",
    phone,
    code,
    expires,
  );
  return code;
}

export async function verifyOtp(phone: string, code: string): Promise<{ ok: boolean; message?: string }> {
  const row = await get<{ code: string; expires_at: string; attempts: number }>("SELECT * FROM otps WHERE phone=?", phone);
  if (!row) return { ok: false, message: "Request a new code first." };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false, message: "That code expired. Request a new one." };
  if (row.attempts >= 5) return { ok: false, message: "Too many tries. Request a new code." };
  if (row.code !== code.trim()) {
    await run("UPDATE otps SET attempts = attempts + 1 WHERE phone=?", phone);
    return { ok: false, message: "That code does not match." };
  }
  await run("DELETE FROM otps WHERE phone=?", phone);
  return { ok: true };
}

/** Streak + XP. Calm by design: a missed day costs nothing but the streak count. */
export async function touchStreak(userId: string, xp = 10) {
  const streak = await get<{ current: number; longest: number; last_active: string | null; xp: number }>(
    "SELECT * FROM streaks WHERE user_id=?",
    userId,
  );
  if (!streak) {
    await run("INSERT INTO streaks(user_id, current, longest, last_active, xp) VALUES(?,?,?,?,?)", userId, 1, 1, today(), xp);
    return { current: 1, longest: 1, xp };
  }
  const t = today();
  if (streak.last_active === t) {
    await run("UPDATE streaks SET xp = xp + ? WHERE user_id=?", xp, userId);
    return { current: streak.current, longest: streak.longest, xp: streak.xp + xp };
  }
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const current = streak.last_active === yesterday ? streak.current + 1 : 1;
  const longest = Math.max(streak.longest, current);
  await run("UPDATE streaks SET current=?, longest=?, last_active=?, xp = xp + ? WHERE user_id=?", current, longest, t, xp, userId);
  return { current, longest, xp: streak.xp + xp };
}

export async function freezeDashboardStreak(userId: string) {
  const s = await get<{ current: number }>("SELECT current FROM streaks WHERE user_id=?", userId);
  return s?.current ?? 0;
}

export async function listSessionsForUser(userId: string) {
  return await all<{ id: string; created_at: string; expires_at: string }>(
    "SELECT id, created_at, expires_at FROM sessions WHERE user_id=? ORDER BY created_at DESC",
    userId,
  );
}
