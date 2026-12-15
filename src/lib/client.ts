"use client";

import { useEffect, useState } from "react";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isForm = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body && !isForm ? { "content-type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    // A 401 means the server no longer knows this session (for example after a
    // Vercel instance reset). Send the student to sign-in instead of a dead end.
    if (res.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/signin")) {
      window.location.assign("/signin?expired=1");
    }
    throw new ApiError(data?.error ?? "Something went wrong.", res.status, data?.code);
  }
  return data as T;
}

export const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const patch = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) });

export const put = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) });

export const del = <T>(path: string) => apiFetch<T>(path, { method: "DELETE" });

export const upload = <T>(path: string, form: FormData) =>
  apiFetch<T>(path, { method: "POST", body: form });

type ApiState<T> = { data: T | null; loading: boolean; error: string | null; status: number | null };

export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [state, setState] = useState<ApiState<T>>({ data: null, loading: Boolean(path), error: null, status: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null, status: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    apiFetch<T>(path)
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null, status: 200 });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const e = err as ApiError;
        setState({ data: null, loading: false, error: e.message, status: e.status ?? null });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, nonce, ...deps]);

  return {
    ...state,
    reload: () => setNonce((n) => n + 1),
    setData: (updater: T | ((prev: T | null) => T | null)) =>
      setState((s) => ({ ...s, data: typeof updater === "function" ? (updater as (p: T | null) => T | null)(s.data) : updater })),
  };
}

export type Me = {
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: "student" | "admin" | "owner";
    language: string;
    plan: "free" | "pro";
    guest: boolean;
    onboarded: boolean;
    settings: Record<string, any>;
    mentorToken: string | null;
    createdAt: string;
  };
  profile: {
    id: string;
    exam_id: string;
    exam_name: string;
    paper: string | null;
    exam_date: string | null;
    daily_hours: number;
    language: string;
    level: string;
    diagnostic_score: number | null;
    strong_subjects: string[];
    weak_subjects: string[];
    exam: { id: string; name: string; short: string } | null;
    daysLeft: number | null;
  } | null;
  streak: { current: number; longest: number; xp: number; weekly_goal?: number };
  dueCards: number;
  unread: number;
  attempts: number;
  lastAttempt: string | null;
  guestLimitReached: boolean;
};

let meCache: Promise<Me | null> | null = null;

export function invalidateMe() {
  meCache = null;
}

export function fetchMe(force = false): Promise<Me | null> {
  if (!meCache || force) {
    meCache = apiFetch<Me>("/api/auth/me")
      .then((me) => (me?.user ? me : null))
      .catch(() => null);
  }
  return meCache;
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchMe().then((data) => {
      if (cancelled) return;
      setMe(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    me,
    loading,
    reload: async () => {
      const fresh = await fetchMe(true);
      setMe(fresh);
      return fresh;
    },
  };
}

/* ------------------------------ formatting ------------------------------ */

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

export function fmtDate(value?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? value + "T00:00:00" : value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", opts);
}

export function fmtDateTime(value?: string | null) {
  return fmtDate(value, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function relative(value?: string | null) {
  if (!value) return "—";
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return "—";
  const diff = Date.now() - t;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return fmtDate(value);
}

export const fmtMoney = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export const pct = (n?: number | null) => `${Math.round(Number(n ?? 0))}%`;

export const minutesLabel = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
};

export function useCountdown(seconds: number, onZero?: () => void) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => setLeft(seconds), [seconds]);
  useEffect(() => {
    if (left <= 0) {
      onZero?.();
      return;
    }
    const t = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  return left;
}

export const clock = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
