"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError, fetchMe, invalidateMe, post } from "@/lib/client";
import { ArrowRight, CheckIcon, ShieldIcon, BoltIcon } from "@/components/icons";
import { BrandMark } from "@/components/brand";
import { ErrorNote, Field, Flash, PageHeader } from "@/components/ui";

type Mode = "login" | "signup" | "otp";

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInFallback />}>
      <SignInInner />
    </Suspense>
  );
}

function SignInFallback() {
  return (
    <div className="container-app grid min-h-dvh place-items-center py-10">
      <div className="card w-full max-w-md p-6">
        <div className="skeleton h-8 w-2/3" />
        <div className="skeleton mt-4 h-40 w-full" />
      </div>
    </div>
  );
}

function SignInInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const afterAuth = async () => {
    invalidateMe();
    const me = await fetchMe(true);
    router.replace(me?.user && !me.user.onboarded ? "/onboarding" : "/home");
  };

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError("");
    setNote(null);
    try {
      await fn();
      await afterAuth();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const arjun = () => run("arjun", () => post("/api/auth/login", { email: "demo@studyai.app", password: "demo1234" }));
  const eerakshi = () => run("eerakshi", () => post("/api/auth/login", { email: "eerakshi@studyai.app", password: "demo1234" }));
  const admin = () => run("admin", () => post("/api/auth/admin-demo"));
  const guest = () => run("guest", () => post("/api/auth/guest"));

  useEffect(() => {
    if (params.get("demo") === "1") {
      void arjun();
    } else if (params.get("demo") === "eerakshi") {
      void eerakshi();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-dvh bg-bg">
      <header className="container-app flex h-16 items-center justify-between">
        <BrandMark href="/" size={34} name="Paraspara Dīkṣā" />
        <Link href="/" className="btn-ghost btn-sm">
          Back
        </Link>
      </header>

      <main id="main" className="container-app grid gap-8 pb-14 pt-2 lg:grid-cols-[1fr_420px] lg:items-start lg:gap-14 lg:pt-8">
        <section className="hidden lg:block">
          <span className="chip chip-accent mb-4">
            <BoltIcon size={14} /> 10-minute set-up
          </span>
          <h1 className="font-display text-[2.4rem] font-bold leading-[1.1] tracking-tight">
            Pick up exactly where you left off.
          </h1>
          <p className="mt-3 max-w-lg text-[1.0625rem] leading-7 text-ink2">
            Your materials, flashcards, mistakes and mock attempts are all saved to one account. Sign in on a phone,
            a laptop or the Android app and the plan follows you.
          </p>
          <ul className="mt-6 space-y-2.5">
            {[
              "Free forever plan — no card, no trial countdown",
              "Practice questions are always labelled, never sold as PYQs",
              "Works offline and on a slow connection",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-sm text-ink2">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-good-soft text-good">
                  <CheckIcon size={13} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="tabbar mb-5">
            <button type="button" className={`tab flex-1 ${mode === "login" ? "tab-active" : ""}`} onClick={() => setMode("login")}>
              Sign in
            </button>
            <button type="button" className={`tab flex-1 ${mode === "signup" ? "tab-active" : ""}`} onClick={() => setMode("signup")}>
              Create account
            </button>
            <button type="button" className={`tab flex-1 ${mode === "otp" ? "tab-active" : ""}`} onClick={() => setMode("otp")}>
              Phone
            </button>
          </div>

          {error ? <div className="mb-4"><ErrorNote message={error} /></div> : null}

          {params.get("expired") === "1" && !error ? (
            <div className="mb-4">
              <Flash tone="info" message="Your session ended. Sign in again to continue where you left off." />
            </div>
          ) : null}

          {mode === "login" ? (
            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                run("login", () => post("/api/auth/login", { email, password }));
              }}
            >
              <Field label="Email" htmlFor="email">
                <input id="email" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </Field>
              <Field label="Password" htmlFor="password">
                <input id="password" type="password" className="input" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
              </Field>
              <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
                {busy === "login" ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
              </button>
              <button type="button" className="btn-outline w-full" disabled={busy !== null} onClick={arjun}>
                {busy === "arjun" ? "Opening demo…" : "Open the Arjun demo"}
              </button>
            </form>
          ) : null}

          {mode === "signup" ? (
            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                run("signup", () => post("/api/auth/signup", { name, email, password }));
              }}
            >
              <Field label="Your name" htmlFor="name">
                <input id="name" className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
              </Field>
              <Field label="Email" htmlFor="su-email">
                <input id="su-email" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </Field>
              <Field label="Password" hint="8 characters minimum. Stored as a scrypt hash, never in plain text." htmlFor="su-password">
                <input id="su-password" type="password" className="input" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password" />
              </Field>
              <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
                {busy === "signup" ? "Creating…" : "Create free account"} <ArrowRight size={17} />
              </button>
              <p className="text-center text-xs text-ink3">
                By continuing you agree to keep practice questions labelled honestly. No spam, no card.
              </p>
            </form>
          ) : null}

          {mode === "otp" ? (
            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!otpSent) {
                  run("otp-request", async () => {
                    const res = await post<{ devCode?: string; note?: string }>("/api/auth/otp-request", { phone });
                    setOtpSent(true);
                    setDevCode(res.devCode ?? null);
                    setNote(res.note ?? null);
                  });
                } else {
                  run("otp-verify", () => post("/api/auth/otp-verify", { phone, code: otp }));
                }
              }}
            >
              <Field label="Mobile number" hint="Indian 10-digit number. OTP sign-in creates the account on first use." htmlFor="phone">
                <div className="flex items-center gap-2">
                  <span className="input flex w-16 items-center justify-center font-semibold">+91</span>
                  <input
                    id="phone"
                    className="input"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="98765 43210"
                  />
                </div>
              </Field>
              {otpSent ? (
                <Field label="6-digit code" htmlFor="otp">
                  <input
                    id="otp"
                    className="input text-center text-lg font-bold tracking-[0.35em]"
                    inputMode="numeric"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                  />
                </Field>
              ) : null}
              <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
                {busy ? "Please wait…" : otpSent ? "Verify and continue" : "Send OTP"}
              </button>
              {devCode ? <Flash tone="info" message={`Development mode: your OTP is ${devCode}.`} /> : null}
              {note ? <p className="text-xs text-ink3">{note}</p> : null}
            </form>
          ) : null}

          <div className="divider" />
          <div className="space-y-2">
            <button type="button" className="btn-outline w-full" disabled={busy !== null} onClick={guest}>
              Continue as guest (1 free quiz)
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-ghost btn-sm" disabled={busy !== null} onClick={arjun}>
                Demo · Arjun
              </button>
              <button type="button" className="btn-ghost btn-sm" disabled={busy !== null} onClick={eerakshi}>
                Demo · Eerakshi
              </button>
            </div>
            <button type="button" className="btn-ghost w-full btn-sm" disabled={busy !== null} onClick={admin}>
              <ShieldIcon size={15} /> Admin demo
            </button>
          </div>

          <p className="mt-4 rounded-lg bg-surface2 p-2.5 text-center text-[0.6875rem] leading-5 text-ink3">
            Demos: <b>demo@studyai.app</b> (Arjun) · <b>eerakshi@studyai.app</b> (Eerakshi) · both{" "}
            <b>demo1234</b>. Admin <b>admin@studyai.app / admin1234</b>. OTP is always 123456 in development.
          </p>
        </section>
      </main>
    </div>
  );
}
