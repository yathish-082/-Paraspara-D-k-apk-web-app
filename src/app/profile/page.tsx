"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, Disclosure, ErrorNote, Field, Meter, PageSkeleton, Pill, Sheet, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BoltIcon, CalendarIcon, CardsIcon, CheckIcon, ClockIcon, DownloadIcon, FlameIcon, LanguagesIcon,
  LogoutIcon, MoonIcon, RefreshIcon, SettingsIcon, ShieldIcon, SparklesIcon, SunIcon, TargetIcon, TrophyIcon,
  UserIcon, WarningIcon,
} from "@/components/icons";
import { ApiError, fetchMe, fmtDate, fmtMoney, invalidateMe, patch, post, useApi, useMe, cn } from "@/lib/client";
import { savePrefs, type Prefs } from "@/lib/prefs";

type SettingsPayload = {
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
    createdAt: string;
  };
  settings: {
    theme: "light" | "dark" | "system";
    fontSize: "sm" | "md" | "lg" | "xl";
    reducedMotion: boolean;
    lowData: boolean;
    reminders: boolean;
    weeklyReport: boolean;
    language: string;
  };
  languages: string[];
  sessions: { id: string; createdAt: string; expiresAt: string }[];
  subscription: { plan: string; status: string; provider: string | null; amount: number; started_at: string; expires_at: string | null } | null;
  usage: { aiUsed: number; aiLimit: number; materials: number; cards: number; attempts: number };
  mentorLink: string | null;
};

type SubPayload = {
  plans: {
    id: string; name: string; price: number; period: string; tagline: string; features: string[]; badge?: string;
    limits: { aiPerDay: number; mocksPerWeek: number; materials: number };
  }[];
  current: { plan: "free" | "pro"; status: string; renewsAt: string | null; provider: string | null };
  invoices: { id: string; plan: string; status: string; provider: string | null; amount: number; started_at: string; expires_at: string | null }[];
  paymentMode: string;
  note: string;
};

const LANG_LABEL: Record<string, string> = {
  en: "English", hi: "हिन्दी", te: "తెలుగు", ta: "தமிழ்", kn: "ಕನ್ನಡ", ml: "മലയാളം", mr: "मराठी", bn: "বাংলা", gu: "ગુજરાતી", pa: "ਪੰਜਾਬੀ",
};
const FONT_SIZES: { id: "sm" | "md" | "lg" | "xl"; label: string }[] = [
  { id: "sm", label: "Small" },
  { id: "md", label: "Default" },
  { id: "lg", label: "Large" },
  { id: "xl", label: "Extra large" },
];

export default function ProfilePage() {
  return (
    <AppShell title="Profile">
      <Profile />
    </AppShell>
  );
}

function Profile() {
  const router = useRouter();
  const me = useMe();
  const settings = useApi<SettingsPayload>("/api/settings");
  const subs = useApi<SubPayload>("/api/subscription");
  const flash = useFlash();
  const [name, setName] = useState("");
  const [prefs, setPrefs] = useState<SettingsPayload["settings"] | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [mentorBusy, setMentorBusy] = useState(false);
  const [native, setNative] = useState<{ lock: boolean; canLock: boolean } | null>(null);

  useEffect(() => {
    const n = (window as any).ParasparaNative;
    if (!n?.isAppLockEnabled) return;
    try {
      setNative({ lock: Boolean(n.isAppLockEnabled()), canLock: Boolean(n.canAppLock()) });
    } catch {
      /* older shell without the lock API */
    }
  }, []);

  useEffect(() => {
    if (settings.data && !prefs) {
      setName(settings.data.user.name);
      setPrefs(settings.data.settings);
      savePrefs({
        theme: settings.data.settings.theme,
        fontSize: settings.data.settings.fontSize,
        reducedMotion: settings.data.settings.reducedMotion,
        lowData: settings.data.settings.lowData,
      });
    }
  }, [settings.data, prefs]);

  if (settings.loading || me.loading) return <PageSkeleton />;
  if (settings.error) return <ErrorNote message={settings.error} onRetry={settings.reload} />;
  if (!settings.data || !prefs) return <ErrorNote message="Your profile could not be loaded." onRetry={settings.reload} />;

  const s = settings.data;
  const u = s.user;
  const profile = me.me?.profile ?? null;
  const streak = me.me?.streak ?? { current: 0, longest: 0, xp: 0 };
  const plan = me.me?.user.plan ?? u.plan;
  const initials = u.name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

  const updatePrefs = (next: Partial<SettingsPayload["settings"]>) => {
    if (!prefs) return;
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    if (next.theme || next.fontSize || next.reducedMotion !== undefined || next.lowData !== undefined) {
      savePrefs({
        theme: merged.theme,
        fontSize: merged.fontSize,
        reducedMotion: merged.reducedMotion,
        lowData: merged.lowData,
      } as Prefs);
    }
  };

  const saveSettings = async (extra: Record<string, unknown> = {}) => {
    setSavingPrefs(true);
    try {
      await patch("/api/settings", {
        name,
        settings: {
          theme: prefs.theme,
          fontSize: prefs.fontSize,
          reducedMotion: prefs.reducedMotion,
          lowData: prefs.lowData,
          reminders: prefs.reminders,
          weeklyReport: prefs.weeklyReport,
        },
        ...extra,
      });
      invalidateMe();
      await fetchMe(true);
      flash.show("Saved. These settings apply on this account everywhere.");
      settings.reload();
      me.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not save your settings.", "bad");
    } finally {
      setSavingPrefs(false);
    }
  };

  const setLanguage = async (code: string) => {
    updatePrefs({ language: code });
    try {
      await patch("/api/settings", { language: code });
      invalidateMe();
      flash.show(`Language set to ${LANG_LABEL[code] ?? code}.`);
      settings.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not change the language.", "bad");
    }
  };

  const regenerateMentor = async () => {
    setMentorBusy(true);
    try {
      await patch("/api/settings", { regenerateMentorToken: true });
      flash.show("New mentor link created. The old link no longer works.");
      settings.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not regenerate the link.", "bad");
    } finally {
      setMentorBusy(false);
    }
  };

  const revokeMentor = async () => {
    setMentorBusy(true);
    try {
      await patch("/api/settings", { revokeMentorToken: true });
      flash.show("Mentor access revoked. Nothing else was changed.");
      settings.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not revoke the link.", "bad");
    } finally {
      setMentorBusy(false);
    }
  };

  const copyMentor = async () => {
    if (!s.mentorLink) return;
    const url = `${window.location.origin}${s.mentorLink}`;
    try {
      await navigator.clipboard.writeText(url);
      flash.show("Mentor link copied. It is read-only.");
    } catch {
      window.prompt("Copy this read-only link:", url);
    }
  };

  const signOut = async () => {
    try {
      await post("/api/auth/logout");
    } catch {
      /* session may already be gone */
    }
    invalidateMe();
    router.replace("/");
  };

  const cancelPro = async () => {
    try {
      const res = await post<{ message: string }>("/api/subscription", { action: "cancel" });
      flash.show(res.message);
      invalidateMe();
      await fetchMe(true);
      subs.reload();
      me.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not cancel.", "bad");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand text-lg font-bold text-brand-ink">
                {initials || "S"}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-xl font-bold leading-tight">{u.name}</h1>
                <p className="truncate text-sm text-ink3">{u.email ?? (u.phone ? `+91 ${u.phone}` : "Guest account")}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Pill tone={plan === "pro" ? "accent" : "neutral"}>{plan === "pro" ? "Pro" : "Free"}</Pill>
                  {u.guest ? <Pill tone="warn">Guest — 1 quiz</Pill> : null}
                  {u.role === "owner" ? <Pill tone="accent">Owner</Pill> : u.role === "admin" ? <Pill tone="brand">Admin</Pill> : null}
                  <span className="text-[0.6875rem] text-ink3">Member since {fmtDate(u.createdAt, { month: "short", year: "numeric" })}</span>
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {u.role === "admin" || u.role === "owner" ? (
                  <Link href="/admin" className="btn-sm btn-outline"><ShieldIcon size={15} /> {u.role === "owner" ? "Control" : "Admin"}</Link>
                ) : null}
                <button type="button" className="btn-sm btn-ghost" onClick={signOut}>
                  <LogoutIcon size={15} /> Sign out
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Streak" value={`${streak.current}d`} hint={`best ${streak.longest}d`} tone="warn" icon={<FlameIcon size={16} />} />
              <Stat label="XP" value={streak.xp.toLocaleString("en-IN")} hint="all time" icon={<BoltIcon size={16} />} />
              <Stat label="Attempts" value={s.usage.attempts} hint="submitted" icon={<TargetIcon size={16} />} />
              <Stat label="Cards" value={s.usage.cards} hint={`${s.usage.materials} materials`} icon={<CardsIcon size={16} />} />
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-base font-bold">Exam profile</h2>
              <Link href="/onboarding" className="btn-xs btn-outline">Change exam or dates</Link>
            </div>
            {profile ? (
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-surface2 p-3">
                  <div className="stat-label">Target</div>
                  <p className="text-sm font-bold">{profile.exam?.short ?? profile.exam_name}</p>
                  <p className="truncate text-[0.6875rem] text-ink3">{profile.exam?.name ?? profile.exam_name}</p>
                </div>
                <div className="rounded-xl border border-line bg-surface2 p-3">
                  <div className="stat-label">Exam date</div>
                  <p className="text-sm font-bold">{fmtDate(profile.exam_date, { day: "numeric", month: "short", year: "numeric" })}</p>
                  <p className="text-[0.6875rem] text-ink3">{profile.daysLeft ?? "—"} days left</p>
                </div>
                <div className="rounded-xl border border-line bg-surface2 p-3">
                  <div className="stat-label">Daily plan</div>
                  <p className="text-sm font-bold">{profile.daily_hours}h / day</p>
                  <p className="text-[0.6875rem] text-ink3 capitalize">{profile.level} baseline</p>
                </div>
              </div>
            ) : (
              <div className="mt-2 rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-sm font-semibold">No exam profile yet</p>
                <p className="mt-0.5 text-xs text-ink3">Pick your exam to get a plan, a mock pattern and analytics that mean something.</p>
                <Link href="/onboarding" className="btn-sm btn-primary mt-2">Set up my exam</Link>
              </div>
            )}
            <p className="mt-2 text-xs text-ink3">
              Changing the exam rebuilds your plan from today. Attempts, cards and mistakes are kept as history.
            </p>
          </Card>

          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold">
              <SettingsIcon size={17} /> Preferences
            </h2>
            <p className="mb-3 text-xs text-ink3">Saved to your account, so the phone and the laptop match.</p>

            {flash.node ? <div className="mb-3">{flash.node}</div> : null}

            <div className="space-y-4">
              <Field label="Display name" htmlFor="p-name">
                <div className="flex gap-2">
                  <input id="p-name" className="input flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
                  <button type="button" className="btn-outline shrink-0" onClick={() => saveSettings()} disabled={savingPrefs || !name.trim()}>
                    Save
                  </button>
                </div>
              </Field>

              <div>
                <span className="label">Appearance</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: "light", label: "Light", icon: SunIcon },
                    { id: "dark", label: "Dark", icon: MoonIcon },
                    { id: "system", label: "System", icon: SettingsIcon },
                  ] as const).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={cn("option justify-center py-2.5 text-sm", prefs.theme === t.id && "option-selected")}
                        onClick={() => updatePrefs({ theme: t.id })}
                        aria-pressed={prefs.theme === t.id}
                      >
                        <Icon size={15} /> {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="label">Text size</span>
                <div className="flex flex-wrap gap-1.5">
                  {FONT_SIZES.map((f) => (
                    <button key={f.id} type="button" className={cn("chip", prefs.fontSize === f.id && "chip-active")} onClick={() => updatePrefs({ fontSize: f.id })} aria-pressed={prefs.fontSize === f.id}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="label">Study language</span>
                <div className="flex flex-wrap gap-1.5">
                  {s.languages.map((code) => (
                    <button key={code} type="button" className={cn("chip", prefs.language === code && "chip-active")} onClick={() => setLanguage(code)} aria-pressed={prefs.language === code}>
                      {LANG_LABEL[code] ?? code}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-ink3">
                  <LanguagesIcon size={12} className="mr-1 inline" />
                  Interface and generated headings use this language where the engine supports it. Question text stays in English for accuracy.
                </p>
              </div>

              <div className="divide-y divide-line rounded-xl border border-line">
                {[
                  { key: "reducedMotion" as const, label: "Reduce motion", hint: "Removes animations and smooth scrolling." },
                  { key: "lowData" as const, label: "Low-data mode", hint: "Fewer images and lighter requests on slow networks." },
                  { key: "reminders" as const, label: "Daily reminders", hint: "One nudge for the day's first session." },
                  { key: "weeklyReport" as const, label: "Weekly report", hint: "A Sunday summary of accuracy, time and weak topics." },
                ].map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{row.label}</p>
                      <p className="text-[0.6875rem] text-ink3">{row.hint}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(prefs[row.key])}
                      aria-label={row.label}
                      onClick={() => updatePrefs({ [row.key]: !prefs[row.key] } as Partial<SettingsPayload["settings"]>)}
                      className={cn("relative h-6 w-11 shrink-0 rounded-full transition", prefs[row.key] ? "bg-brand" : "bg-line")}
                    >
                      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", prefs[row.key] ? "left-[22px]" : "left-0.5")} />
                    </button>
                  </div>
                ))}
              </div>

              <button type="button" className="btn-primary w-full" onClick={() => saveSettings()} disabled={savingPrefs}>
                {savingPrefs ? "Saving…" : "Save preferences"} <CheckIcon size={16} />
              </button>
            </div>
          </Card>

          {native ? (
            <Card>
              <h2 className="font-display text-base font-bold">Android app</h2>
              <p className="text-xs text-ink3">These controls live in the APK shell on this phone.</p>
              <div className="mt-3 divide-y divide-line rounded-xl border border-line">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">App lock</p>
                    <p className="text-[0.6875rem] text-ink3">
                      {native.canLock
                        ? "Fingerprint, face or phone PIN when the app reopens."
                        : "Add a fingerprint, face or PIN to this phone first."}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={native.lock}
                    aria-label="App lock"
                    disabled={!native.canLock}
                    onClick={() => {
                      const n = (window as any).ParasparaNative;
                      n.setAppLock(!native.lock);
                      setNative({ ...native, lock: !native.lock });
                    }}
                    className={cn("relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40", native.lock ? "bg-brand" : "bg-line")}
                  >
                    <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", native.lock ? "left-[22px]" : "left-0.5")} />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Share the app</p>
                    <p className="text-[0.6875rem] text-ink3">Send the download link to a friend.</p>
                  </div>
                  <button
                    type="button"
                    className="btn-xs btn-outline shrink-0"
                    onClick={() => (window as any).ParasparaNative.share("Paraspara Dīkṣā - study app\nhttps://yathish-ai.vercel.app/download")}
                  >
                    Share
                  </button>
                </div>
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold">Plan & billing</h2>
                <p className="text-xs text-ink3">
                  {plan === "pro" ? "Pro is active. All limits are lifted." : "Free plan. No card, no trial countdown."}
                </p>
              </div>
              <Pill tone={plan === "pro" ? "accent" : "neutral"}>{plan === "pro" ? "Pro" : "Free"}</Pill>
            </div>

            {subs.data ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg bg-surface2 px-2.5 py-2">
                    <div className="stat-label">AI actions</div>
                    <div className="text-sm font-bold tabular-nums">{s.usage.aiUsed} / {s.usage.aiLimit === 5000 ? "∞" : s.usage.aiLimit}</div>
                    <div className="mt-1"><Meter value={s.usage.aiLimit ? (s.usage.aiUsed / s.usage.aiLimit) * 100 : 0} tone={s.usage.aiUsed / s.usage.aiLimit > 0.8 ? "warn" : "brand"} /></div>
                  </div>
                  <div className="rounded-lg bg-surface2 px-2.5 py-2">
                    <div className="stat-label">Materials</div>
                    <div className="text-sm font-bold tabular-nums">{s.usage.materials}</div>
                    <div className="mt-1 text-[0.625rem] text-ink3">{plan === "pro" ? "unlimited" : "10 on free"}</div>
                  </div>
                  <div className="rounded-lg bg-surface2 px-2.5 py-2">
                    <div className="stat-label">Renews</div>
                    <div className="text-sm font-bold">{subs.data.current.renewsAt ? fmtDate(subs.data.current.renewsAt, { day: "numeric", month: "short" }) : "—"}</div>
                    <div className="mt-1 text-[0.625rem] text-ink3 capitalize">{subs.data.current.provider ?? "no payment"}</div>
                  </div>
                  <div className="rounded-lg bg-surface2 px-2.5 py-2">
                    <div className="stat-label">Mode</div>
                    <div className="text-sm font-bold capitalize">{subs.data.paymentMode}</div>
                    <div className="mt-1 text-[0.625rem] text-ink3">{subs.data.paymentMode === "sandbox" ? "nothing charged" : "live"}</div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {plan === "pro" ? (
                    <>
                      <button type="button" className="btn-sm btn-outline" onClick={() => setPayOpen(true)}>View plans</button>
                      <button type="button" className="btn-sm btn-ghost text-bad" onClick={cancelPro}>Cancel Pro</button>
                    </>
                  ) : (
                    <button type="button" className="btn-sm btn-primary" onClick={() => setPayOpen(true)}>
                      <SparklesIcon size={15} /> Upgrade to Pro
                    </button>
                  )}
                  <Link href="/engine" className="btn-sm btn-ghost">Engine & data <ArrowRight size={13} /></Link>
                </div>

                {subs.data.invoices.length ? (
                  <div className="mt-3">
                    <Disclosure title={`Invoices (${subs.data.invoices.length})`}>
                      <div className="space-y-1.5">
                        {subs.data.invoices.map((inv) => (
                          <div key={inv.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 px-2.5 py-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{inv.plan} · {inv.status}</p>
                              <p className="text-[0.625rem] text-ink3">{fmtDate(inv.started_at, { day: "numeric", month: "short", year: "numeric" })} · {inv.provider ?? "sandbox"}</p>
                            </div>
                            <span className="shrink-0 font-bold tabular-nums">{fmtMoney(inv.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </Disclosure>
                  </div>
                ) : null}

                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
                  <WarningIcon size={13} className="mt-0.5 shrink-0" /> {subs.data.note}
                </p>
              </>
            ) : subs.loading ? (
              <div className="mt-3 skeleton h-20 w-full" />
            ) : (
              <p className="mt-2 text-sm text-ink2">Billing could not be loaded. Your current plan keeps working.</p>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-1 font-display text-base font-bold">Mentor access</h2>
            <p className="mb-2 text-xs text-ink3">
              A read-only progress link for a teacher, parent or senior. It never shows email, phone or individual answers.
            </p>
            {s.mentorLink ? (
              <>
                <div className="rounded-lg bg-surface2 px-2.5 py-2">
                  <p className="break-all text-[0.6875rem] font-semibold text-brand">{s.mentorLink}</p>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" className="btn-xs btn-primary" onClick={copyMentor}>Copy link</button>
                  <a href={s.mentorLink} target="_blank" rel="noreferrer" className="btn-xs btn-outline">Preview</a>
                  <button type="button" className="btn-xs btn-ghost" onClick={regenerateMentor} disabled={mentorBusy}>
                    {mentorBusy ? "Working…" : "Regenerate"}
                  </button>
                  <button type="button" className="btn-xs btn-ghost text-bad" onClick={revokeMentor} disabled={mentorBusy}>Revoke</button>
                </div>
                <p className="mt-2 text-[0.6875rem] text-ink3">Regenerating instantly disconnects the old link.</p>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-3 text-center">
                <p className="text-sm font-semibold">No mentor link</p>
                <p className="mt-0.5 text-xs text-ink3">Create one when you want a second pair of eyes on the plan.</p>
                <button type="button" className="btn-sm btn-primary mt-2" onClick={regenerateMentor} disabled={mentorBusy}>
                  {mentorBusy ? "Creating…" : "Create mentor link"}
                </button>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Where to go next</h2>
            <div className="space-y-1.5">
              {[
                { href: "/planner", icon: CalendarIcon, label: "Study planner", hint: "Sessions and focus timer" },
                { href: "/progress", icon: TrophyIcon, label: "Progress", hint: "Accuracy and weak topics" },
                { href: "/syllabus", icon: TargetIcon, label: "Syllabus tracker", hint: "Coverage and PYQ weight" },
                { href: "/current-affairs", icon: BoltIcon, label: "Current affairs", hint: "Daily capsule" },
                { href: "/community", icon: UserIcon, label: "Community", hint: "Leaderboard and rooms" },
                { href: "/offline", icon: DownloadIcon, label: "Offline & app", hint: "Install, low-data, downloads" },
              ].map((x) => {
                const Icon = x.icon;
                return (
                  <Link key={x.href} href={x.href} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-surface2">
                    <Icon size={16} className="shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{x.label}</span>
                    <span className="shrink-0 text-[0.625rem] text-ink3">{x.hint}</span>
                  </Link>
                );
              })}
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold">
              <ClockIcon size={16} /> Active sessions
            </h2>
            {s.sessions.length ? (
              <div className="space-y-1.5">
                {s.sessions.slice(0, 5).map((sess, i) => (
                  <div key={sess.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink2">{i === 0 ? "This device" : `Session ${i + 1}`}</span>
                    <span className="text-[0.625rem] text-ink3">expires {fmtDate(sess.expiresAt)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink2">No other active sessions.</p>
            )}
            <button type="button" className="btn-sm btn-outline mt-3 w-full" onClick={signOut}>
              <LogoutIcon size={15} /> Sign out of this device
            </button>
          </Card>

          <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <RefreshIcon size={14} className="mt-0.5 shrink-0" />
              Guest accounts can submit one quiz. Create an account to keep your plan, cards and attempts; nothing from the
              guest session is sold or shared.
            </p>
          </div>
        </div>
      </div>

      <CheckoutSheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        data={subs.data}
        currentPlan={plan}
        onDone={async (message) => {
          flash.show(message);
          setPayOpen(false);
          invalidateMe();
          await fetchMe(true);
          subs.reload();
          me.reload();
        }}
      />
    </div>
  );
}

function CheckoutSheet({
  open,
  onClose,
  data,
  currentPlan,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  data: SubPayload | null;
  currentPlan: "free" | "pro";
  onDone: (message: string) => void;
}) {
  const paid = (data?.plans ?? []).filter((p) => p.id !== "free");
  const [planId, setPlanId] = useState(paid[0]?.id ?? "pro-monthly");
  const [provider, setProvider] = useState<"upi" | "card" | "netbanking">("upi");
  const [upiId, setUpiId] = useState("");
  const [last4, setLast4] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await post<{ message: string }>("/api/subscription", { action: "subscribe", planId, provider, upiId, last4 });
      onDone(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The payment could not be simulated. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={currentPlan === "pro" ? "Plans" : "Go Pro"}
      wide
      footer={
        currentPlan === "pro" ? (
          <button type="button" className="btn-ghost" onClick={onClose}>Close</button>
        ) : (
          <>
            <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Not now</button>
            <button type="button" className="btn-primary" onClick={submit} disabled={busy}>
              {busy ? "Processing…" : "Pay in sandbox"}
            </button>
          </>
        )
      }
    >
      {error ? <ErrorNote message={error} /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {paid.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPlanId(p.id)}
            className={cn("rounded-xl border p-3 text-left transition", planId === p.id ? "border-brand bg-brand-soft" : "border-line hover:bg-surface2")}
            aria-pressed={planId === p.id}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">{p.name}</span>
              {p.badge ? <Pill tone="accent">{p.badge}</Pill> : null}
            </div>
            <p className="mt-1 font-display text-xl font-bold">{fmtMoney(p.price)}<span className="text-xs font-medium text-ink3"> / {p.period}</span></p>
            <p className="mt-0.5 text-[0.6875rem] text-ink2">{p.tagline}</p>
            <ul className="mt-1.5 space-y-0.5">
              {p.features.slice(0, 4).map((f) => (
                <li key={f} className="flex items-start gap-1.5 text-[0.6875rem] text-ink2"><CheckIcon size={11} className="mt-0.5 shrink-0 text-good" /> {f}</li>
              ))}
            </ul>
          </button>
        ))}
      </div>

      {currentPlan === "pro" ? (
        <p className="rounded-lg bg-surface2 px-3 py-2.5 text-xs text-ink3">
          You are already on Pro. Cancel or change plans from the profile screen. Sandbox payments never charge a card.
        </p>
      ) : (
        <>
          <div>
            <span className="label">Payment method</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(["upi", "card", "netbanking"] as const).map((p) => (
                <button key={p} type="button" className={cn("chip justify-center capitalize", provider === p && "chip-active")} onClick={() => setProvider(p)} aria-pressed={provider === p}>
                  {p === "upi" ? "UPI" : p === "card" ? "Card" : "Net banking"}
                </button>
              ))}
            </div>
          </div>

          {provider === "upi" ? (
            <Field label="UPI ID" hint="Sandbox only. The server keeps a masked hint like a***@bank, never the full ID." htmlFor="upi">
              <input id="upi" className="input" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@bank" autoComplete="off" />
            </Field>
          ) : provider === "card" ? (
            <Field label="Last 4 digits" hint="This is a sandbox. Do not enter a real card number — only 4 digits are accepted and only a masked hint is stored." htmlFor="last4">
              <input id="last4" className="input" inputMode="numeric" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4242" autoComplete="off" />
            </Field>
          ) : (
            <p className="rounded-lg bg-surface2 px-3 py-2.5 text-xs text-ink3">
              Net banking is simulated in the sandbox. The real gateway would redirect to your bank and return a signed
              webhook; this app would then activate Pro through the same code path.
            </p>
          )}

          <p className="flex items-start gap-1.5 rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
            <WarningIcon size={13} className="mt-0.5 shrink-0" />
            {data?.note ?? "Payments are in sandbox mode: nothing is charged."}
          </p>
        </>
      )}
    </Sheet>
  );
}
