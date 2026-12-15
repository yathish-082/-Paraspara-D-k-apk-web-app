"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Meter, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import {
  ArrowRight, BoltIcon, CalendarIcon, CardsIcon, CheckIcon, ClockIcon, FlameIcon, PlusIcon, SparklesIcon,
  TargetIcon, UploadIcon, WarningIcon, PlayIcon, TrophyIcon, RefreshIcon,
} from "@/components/icons";
import { patch, pct, useApi, cn, minutesLabel, fmtDate } from "@/lib/client";

type PlanItem = {
  id: string;
  date: string;
  slot: string | null;
  kind: string;
  title: string;
  subject: string | null;
  topic: string | null;
  minutes: number;
  status: string;
  order_idx: number;
};

type Dash = {
  user: { name: string; plan: string; guest: boolean; language: string };
  exam: { id: string; name: string; short: string; date: string; daysLeft: number | null; dailyHours: number; level: string } | null;
  streak: { current: number; longest: number; xp: number };
  today: { date: string; items: PlanItem[]; done: number; total: number; overdue: number; pendingRevisions: number; minutesPlanned: number };
  cards: { due: number; total: number; leeches: number; new: number };
  trend: { date: string; accuracy: number; attempts: number; score: number }[];
  weak: { subject: string; topic: string; accuracy: number; attempts: number; severity?: string }[];
  week: { attempts: number; accuracy: number; correct: number; wrong: number; skipped: number; studyMinutes: number };
  continueCard: { type: string; title: string; subtitle: string; href: string; cta: string } | null;
  notifications: { id: string; title: string; body: string; kind: string; created_at: string }[];
  upcomingTest: PlanItem | null;
  accuracy30: number;
};

const KIND_META: Record<string, { label: string; tone: "brand" | "good" | "warn" | "neutral" | "accent"; href: (i: PlanItem) => string }> = {
  study: { label: "Study", tone: "brand", href: (i) => `/library?q=${encodeURIComponent(i.topic ?? "")}` },
  revision: { label: "Revise", tone: "warn", href: () => "/practice/flashcards" },
  practice: { label: "Practice", tone: "neutral", href: (i) => `/practice/quiz?topic=${encodeURIComponent(i.topic ?? "")}` },
  test: { label: "Test", tone: "accent", href: () => "/mocks" },
  break: { label: "Break", tone: "neutral", href: () => "/planner" },
};

export default function HomePage() {
  return (
    <AppShell title="Today">
      <Home />
    </AppShell>
  );
}

function Home() {
  const dash = useApi<Dash>("/api/dashboard");
  const flash = useFlash();
  const [marking, setMarking] = useState<string | null>(null);
  const [localDone, setLocalDone] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (dash.data?.exam) {
      document.title = `Today · ${dash.data.exam.short} · StudyAI`;
    }
  }, [dash.data?.exam]);

  if (dash.loading) return <PageSkeleton />;
  if (dash.error) return <ErrorNote message={dash.error} onRetry={dash.reload} />;
  const d = dash.data!;

  if (!d.exam) {
    return (
      <EmptyState
        icon={<TargetIcon size={24} />}
        title="Pick your exam to start"
        body="Three quick questions — exam, date, hours — and StudyAI builds a day-by-day plan with revision and mocks."
        action={{ label: "Set up my plan", href: "/onboarding" }}
        secondary={{ label: "Explore the library first", href: "/library" }}
      />
    );
  }

  const doneMap = (i: PlanItem) => localDone[i.id] ?? i.status === "done";
  const doneCount = d.today.items.filter(doneMap).length;

  const markDone = async (item: PlanItem) => {
    setMarking(item.id);
    try {
      await patch("/api/plan", { itemId: item.id, status: doneMap(item) ? "pending" : "done" });
      setLocalDone((m) => ({ ...m, [item.id]: !doneMap(item) }));
      flash.show(doneMap(item) ? "Moved back to pending." : "Nice — session logged. +8 XP");
    } catch {
      flash.show("Could not update that session. Check your connection.", "bad");
    } finally {
      setMarking(null);
    }
  };

  const trendPoints = d.trend.length ? d.trend.map((t) => t.accuracy) : [0, 0];

  return (
    <div className="space-y-4">
      <div className="animate-fade flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand">
            {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1 className="mt-0.5 font-display text-[1.55rem] font-bold leading-tight sm:text-2xl">
            {greeting()}, {d.user.name.split(/\s+/)[0]}.
          </h1>
          <p className="mt-0.5 text-sm text-ink2">
            {d.exam.short} · {d.exam.daysLeft ?? "—"} days left · {d.exam.level} baseline
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/practice/flashcards" className="btn-outline btn-sm">
            <CardsIcon size={16} /> Review cards
          </Link>
          <Link href="/practice/quiz" className="btn-primary btn-sm">
            <PlayIcon size={15} /> Quick quiz
          </Link>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      {d.today.overdue > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-warn">
            <WarningIcon size={17} /> {d.today.overdue} earlier session{d.today.overdue > 1 ? "s" : ""} still open.
          </p>
          <Link href="/planner" className="btn-xs btn-outline">
            Re-plan <ArrowRight size={13} />
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          {d.continueCard ? (
            <Link href={d.continueCard.href} className="card block border-brand/30 bg-brand-soft/40 p-4 transition hover:bg-brand-soft/70">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="badge bg-brand text-white">CONTINUE</span>
                  <h2 className="mt-1.5 font-display text-lg font-bold">{d.continueCard.title}</h2>
                  <p className="mt-0.5 text-sm text-ink2">{d.continueCard.subtitle}</p>
                </div>
                <span className="btn-xs btn-primary shrink-0">{d.continueCard.cta}</span>
              </div>
            </Link>
          ) : null}

          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">Today’s plan</h2>
                <p className="text-xs text-ink3">
                  {doneCount} of {d.today.items.length} done · {minutesLabel(d.today.minutesPlanned)} planned
                </p>
              </div>
              <Link href="/planner" className="btn-xs btn-ghost">
                Full week <ArrowRight size={13} />
              </Link>
            </div>
            <Meter value={d.today.items.length ? (doneCount / d.today.items.length) * 100 : 0} />

            <div className="mt-3 space-y-2">
              {d.today.items.length ? (
                d.today.items.map((item) => {
                  const meta = KIND_META[item.kind] ?? KIND_META.study;
                  const done = doneMap(item);
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3 transition",
                        done ? "border-good/40 bg-good-soft/40" : "border-line bg-surface",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => markDone(item)}
                        disabled={marking === item.id}
                        className={cn(
                          "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition",
                          done ? "border-good bg-good text-white" : "border-line text-transparent hover:border-brand",
                        )}
                        aria-label={done ? `Mark ${item.title} as not done` : `Mark ${item.title} as done`}
                        aria-pressed={done}
                      >
                        <CheckIcon size={15} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                          <span className="text-[0.6875rem] font-semibold text-ink3">
                            <ClockIcon size={11} className="mr-0.5 inline" />
                            {item.minutes} min
                          </span>
                        </div>
                        <p className={cn("mt-1 text-sm font-semibold leading-5", done && "line-through opacity-70")}>{item.title}</p>
                        <p className="text-xs text-ink3">{item.topic ?? item.subject ?? "General"}</p>
                      </div>
                      <Link href={meta.href(item)} className="btn-xs btn-outline shrink-0">
                        Open
                      </Link>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-line p-5 text-center">
                  <p className="text-sm font-semibold">Nothing scheduled for today.</p>
                  <p className="mt-0.5 text-xs text-ink3">Set a focus block, or take a 10-question quiz to give the plan data.</p>
                  <div className="mt-3 flex justify-center gap-2">
                    <Link href="/planner" className="btn-sm btn-outline">Set a session</Link>
                    <Link href="/practice/quiz" className="btn-sm btn-primary">Start quiz</Link>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Streak" value={`${d.streak.current}d`} hint={`Best ${d.streak.longest}d`} icon={<FlameIcon size={17} className="text-accent" />} tone="warn" />
            <Stat label="Due cards" value={d.cards.due} hint={`${d.cards.new} new`} icon={<CardsIcon size={17} />} />
            <Stat label="This week" value={`${d.week.attempts}`} hint="attempts" icon={<TargetIcon size={17} />} />
            <Stat label="Accuracy" value={pct(d.week.accuracy)} hint="last 7 days" tone={d.week.accuracy >= 60 ? "good" : d.week.accuracy ? "warn" : "default"} />
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Accuracy trend</h2>
              <span className="text-xs font-semibold text-ink3">last 30 days</span>
            </div>
            {d.trend.length ? (
              <>
                <Sparkline data={trendPoints} label="Accuracy over the last 30 days" tone={d.week.accuracy >= 60 ? "good" : "brand"} />
                <div className="mt-1 flex items-center justify-between text-xs text-ink3">
                  <span>{d.trend[0] ? fmtDate(d.trend[0].date) : ""}</span>
                  <span className="font-bold text-ink">{d.accuracy30}% avg</span>
                  <span>{d.trend[d.trend.length - 1] ? fmtDate(d.trend[d.trend.length - 1].date) : ""}</span>
                </div>
              </>
            ) : (
              <div className="py-4 text-center">
                <p className="text-sm text-ink2">No attempts yet. The line starts after your first quiz.</p>
                <Link href="/practice/quiz" className="btn-sm btn-primary mt-2">Take a 10-question quiz</Link>
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Fix a weak topic</h2>
              <Link href="/progress" className="text-xs font-bold text-brand">All</Link>
            </div>
            {d.weak.length ? (
              <div className="space-y-2">
                {d.weak.slice(0, 3).map((w) => (
                  <div key={`${w.subject}-${w.topic}`} className="rounded-xl border border-line p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{w.topic}</p>
                        <p className="truncate text-xs text-ink3">{w.subject}</p>
                      </div>
                      <span className={cn("shrink-0 text-sm font-bold tabular-nums", w.accuracy < 45 ? "text-bad" : "text-warn")}>{Math.round(w.accuracy)}%</span>
                    </div>
                    <div className="mt-1.5">
                      <Meter value={w.accuracy} tone={w.accuracy < 45 ? "bad" : "warn"} />
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <Link href={`/practice/quiz?topic=${encodeURIComponent(w.topic)}`} className="btn-xs btn-primary">Fix it</Link>
                      <Link href={`/practice/flashcards?topic=${encodeURIComponent(w.topic)}`} className="btn-xs btn-outline">Cards</Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-3 text-center">
                <p className="text-sm text-ink2">No weak topic yet — the app needs a few attempts before it can name one.</p>
                <Link href="/practice/quiz" className="btn-sm btn-outline mt-2">Give it data</Link>
              </div>
            )}
          </Card>

          {d.upcomingTest ? (
            <Link href="/mocks" className="card flex items-center gap-3 p-4 transition hover:bg-surface2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                <TrophyIcon size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-ink3">Next test · {fmtDate(d.upcomingTest.date)}</p>
                <p className="truncate text-sm font-semibold">{d.upcomingTest.title}</p>
                <p className="text-xs text-ink3">{d.upcomingTest.minutes} min · exam pattern</p>
              </div>
              <ArrowRight size={18} className="shrink-0 text-ink3" />
            </Link>
          ) : null}

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Quick actions</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { href: "/library", icon: UploadIcon, label: "Upload material" },
                { href: "/practice/quiz", icon: SparklesIcon, label: "Generate quiz" },
                { href: "/mocks", icon: TargetIcon, label: "Mock centre" },
                { href: "/current-affairs", icon: BoltIcon, label: "Current affairs" },
                { href: "/planner", icon: CalendarIcon, label: "Planner" },
                { href: "/syllabus", icon: PlusIcon, label: "Syllabus tracker" },
              ].map((a) => {
                const Icon = a.icon;
                return (
                  <Link key={a.href + a.label} href={a.href} className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2.5 text-xs font-semibold hover:bg-surface2">
                    <Icon size={16} className="shrink-0 text-brand" />
                    <span className="min-w-0 truncate">{a.label}</span>
                  </Link>
                );
              })}
            </div>
          </Card>

          {d.notifications.length ? (
            <Card>
              <h2 className="mb-2 font-display text-base font-bold">Recent</h2>
              <div className="space-y-2">
                {d.notifications.map((n) => (
                  <div key={n.id} className="rounded-lg bg-surface2 px-3 py-2">
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="text-xs text-ink2">{n.body}</p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs text-ink3">
            <p className="flex items-start gap-2">
              <RefreshIcon size={14} className="mt-0.5 shrink-0" />
              Plan auto-rebalances when you miss a day. Nothing is deleted — missed sessions move forward.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
