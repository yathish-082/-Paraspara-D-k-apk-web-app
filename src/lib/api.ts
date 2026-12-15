/** Route helpers: bootstrap, JSON errors, auth guard, AI quota. */
import { NextResponse } from "next/server";
import { ensureSeed } from "./seed";
import { AuthError, requireUser, type User } from "./auth";
import { get, run, today } from "./db";

let booted = false;
let bootPromise: Promise<void> | null = null;
export function bootstrap(): Promise<void> {
  if (booted) return Promise.resolve();
  const g = globalThis as unknown as { __studyaiBooted?: boolean };
  if (g.__studyaiBooted) {
    booted = true;
    return Promise.resolve();
  }
  if (!bootPromise) {
    bootPromise = ensureSeed().then(() => {
      g.__studyaiBooted = true;
      booted = true;
    });
  }
  return bootPromise;
}

export class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message: string, code?: string) => new HttpError(400, message, code);
export const forbidden = (message: string) => new HttpError(403, message);

const NO_STORE = { "cache-control": "no-store, max-age=0" };

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function errorResponse(err: unknown) {
  if (err instanceof AuthError) return json({ error: err.message, code: "auth" }, 401);
  if (err instanceof HttpError) return json({ error: err.message, code: err.code ?? "error" }, err.status);
  const message = err instanceof Error ? err.message : "Something went wrong.";
  console.error("[studyai]", err);
  return json({ error: "Something went wrong on our side. Nothing was lost — try again.", detail: message }, 500);
}

/** Wraps a route so every handler gets bootstrap + uniform errors. */
export async function api(fn: () => Promise<unknown> | unknown): Promise<Response> {
  try {
    await bootstrap();
    const out = await fn();
    if (out instanceof Response) return out;
    return json(out ?? { ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function withUser<T>(fn: (user: User) => Promise<T> | T): Promise<T> {
  const user = await requireUser();
  return fn(user);
}

export async function readJson<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw badRequest("The request body was not valid JSON.");
  }
}

export async function spendAi(user: User, units = 1) {
  const day = today();
  const used = user.daily_ai_day === day ? user.daily_ai_used : 0;
  const limit = user.plan === "pro" ? 5000 : 12;
  if (used + units > limit) {
    throw new HttpError(
      402,
      user.plan === "pro"
        ? "You have hit today's fair-use cap. It resets at midnight."
        : `The free plan includes ${limit} AI actions a day. Upgrade to Pro for unlimited study sets, or come back tomorrow — your work is saved.`,
      "quota",
    );
  }
  await run("UPDATE users SET daily_ai_used=?, daily_ai_day=? WHERE id=?", used + units, day, user.id);
}

export function param<T = string>(value: T | undefined, name: string): T {
  if (value === undefined) throw badRequest(`${name} is required.`);
  return value;
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function parseIntOr(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export function userFlag(user: User, key: string, fallback = false): boolean {
  try {
    const settings = JSON.parse(user.settings || "{}");
    return settings?.[key] ?? fallback;
  } catch {
    return fallback;
  }
}

export function requireAdmin(user: User) {
  if (user.role !== "admin" && user.role !== "owner") throw forbidden("Admin access only. Use the admin demo account from the profile screen.");
}

/** The owner is the single account with total control (people, roles, content, flags). */
export function requireOwner(user: User) {
  if (user.role !== "owner") throw forbidden("Only the owner account can manage people and access.");
}
