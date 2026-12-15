"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Meter, PageSkeleton, Pill, Ring, Skeleton, Stat, useFlash } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import {
  ArrowRight, BoltIcon, CardsIcon, CheckIcon, ClockIcon, FlameIcon, SparklesIcon,
  TargetIcon, WarningIcon, PlayIcon, TrophyIcon, RefreshIcon, BookIcon, MapIcon, NoteIcon,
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

type SubjectTopic = {
  id: string;
  topic: string;
  weight: number;
  status: "not_started" | "learning" | "revised" | "mastered";
  pyqCount: number;
  mastery: number | null;
  attempts: number;
};

type Subject = {
  subject: string;
  topics: SubjectTopic[];
  done: number;
  total: number;
  pyq: number;
  coverage: number;
};

type Syllabus = {
  needsExam?: boolean;
  exam: { id: string; name: string; short: string } | null;
  subjects: Subject[];
  coverage: number;
  totalTopics: number;
  doneTopics: number;
  pyqLoaded: number;
  note: string | null;
};

const KIND_META: Record<string, { label: string; tone: "brand" | "good" | "warn" | "neutral" | "accent"; href: (i: PlanItem) => string }> = {
  study: { label: "Study", tone: "brand", href: (i) => `/library?q=${encodeURIComponent(i.topic ?? "")}` },
  revision: { label: "Revise", tone: "warn", href: () => "/practice/flashcards" },
  practice: { label: "Practice", tone: "neutral", href: (i) => `/practice/quiz?topic=${encodeURIComponent(i.topic ?? "")}` },
  test: { label: "Test", tone: "accent", href: () => "/mocks" },
  break: { label: "Break", tone: "neutral", href: () => "/planner" },
};

/** Each subject gets a stable colour band and icon, in the order the API returns them. */
const SUBJECT_STYLE = [
  { bar: "bg-gradient-to-r from-[#0F2A5C] to-[#2563EB]", soft: "bg-brand-soft", text: "text-brand", icon: BookIcon },
  { bar: "bg-gradient-to-r from-[#1E40AF] to-[#38BDF8]", soft: "bg-accent-soft", text: "text-accent-ink", icon: MapIcon },
  { bar: "bg-gradient-to-r from-[#0F766E] to-[#34D399]", soft: "bg-good-soft", text: "text-good", icon: TargetIcon },
  { bar: "bg-gradient-to-r from-[#9D174D] to-[#F472B6]", soft: "bg-bad-soft", text: "text-bad", icon: NoteIcon },
  { bar: "bg-gradient-to-r from-[#92400E] to-[#FBBF24]", soft: "bg-warn-soft", text: "text-warn", icon: TrophyIcon },
];

export default function HomePage() {
  return (
    <AppShell title="Today">
      <Home />
    </AppShell>
  );
}

function Home() {
  const dash = useApi<Dash>("/api/dashboard");
  const syl = useApi<Syllabus>("/api/syllabus");
  const flash = useFlash();
  const [marking, setMarking] = useState<string | null>(null);
  const [localDone, setLocalDone] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (dash.data?.exam) {
      document.title = `Today · ${dash.data.exam.short} · Paraspara Dīkṣā`;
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
        body="Three quick questions — exam, date, hours — and Paraspara Dīkṣā builds a day-by-day plan with revision and mocks."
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
  const subjects = syl.data?.subjects ?? [];

  const practice = [
    { href: "/practice/quiz", Icon: SparklesIcon, label: "Quick quiz", hint: "10 adaptive questions", card: "border-brand/25 bg-brand-soft/40", iconWrap: "bg-brand text-brand-ink" },
    { href: "/practice/flashcards", Icon: CardsIcon, label: "Flashcards", hint: `${d.cards.due} due now`, card: "border-accent/25 bg-accent-soft/50", iconWrap: "bg-accent text-white" },
    { href: "/mocks", Icon: TargetIcon, label: "Mock test", hint: "Exam pattern", card: "border-good/25 bg-good-soft/50", iconWrap: "bg-good text-white" },
    { href: "/current-affairs", Icon: BoltIcon, label: "Current affairs", hint: "Today's notes", card: "border-warn/25 bg-warn-soft/50", iconWrap: "bg-warn text-white" },
  ];

  return (
    <div className="space-y-4">
      {/* Exam header + mission card, like the reference's "Preparing for…" bar. */}
      <section className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A1F44] via-[#123566] to-[#1E4E9C] p-5 text-white shadow-card">
        <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-white/5" aria-hidden="true" />
        <div className="pointer-events-none absolute right-16 top-20 h-24 w-24 rounded-full bg-[#60A5FA]/20 blur-2xl" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-paraspara-192.png" alt="" className="h-12 w-12 shrink-0 rounded-2xl ring-2 ring-white/30" />
          <div className="min-w-0">
            <p className="text-[0.625rem] font-bold uppercase tracking-[0.18em]">Preparing for</p>
            <p className="truncate font-display text-xl font-bold leading-tight">{d.exam.name}</p>
            <p className="text-xs">
              {d.exam.date ? `Exam on ${fmtDate(d.exam.date)}` : "Exam date not set"} · {d.exam.dailyHours}h/day
            </p>
          </div>
          <Link href="/onboarding" className="ml-auto shrink-0 rounded-xl bg-white/15 px-2.5 py-1.5 text-[0.6875rem] font-bold hover:bg-white/25">
            Change
          </Link>
        </div>

        <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
          {([
            [d.exam.daysLeft ?? "—", "days left"],
            [`${d.streak.current}d`, "streak"],
            [pct(d.week.accuracy), "accuracy"],
          ] as [string | number, string][]).map(([value, label]) => (
            <div key={label} className="rounded-2xl bg-white/10 px-1 py-2">
              <div className="font-display text-lg font-bold leading-tight tabular-nums">{value}</div>
              <div className="text-[0.625rem] font-semibold uppercase tracking-wide">{label}</div>
            </div>
          ))}
        </div>

        <Link
          href={d.continueCard?.href ?? "/practice/quiz"}
          className="relative mt-3 flex items-center gap-2 rounded-2xl bg-white/15 px-3.5 py-3 text-sm font-semibold hover:bg-white/25"
        >
          <PlayIcon size={16} />
          <span className="min-w-0 flex-1 truncate">{d.continueCard ? d.continueCard.title : "Start a quick quiz"}</span>
          <ArrowRight size={16} />
        </Link>
      </section>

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

      {/* Subjects rail: progress + the next chapter to open. */}
      <section className="animate-rise space-y-2">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Subjects</h2>
            <p className="text-xs text-ink3">
              {syl.data
                ? `${syl.data.coverage}% coverage · ${syl.data.doneTopics}/${syl.data.totalTopics} topics touched`
                : "Your exam syllabus, chapter by chapter"}
            </p>
          </div>
          <Link href="/syllabus" className="btn-xs btn-ghost shrink-0">
            All <ArrowRight size={12} />
          </Link>
        </div>

        {syl.loading ? (
          <div className="flex gap-3 overflow-hidden">
            <Skeleton className="h-52 w-[265px] shrink-0 rounded-2xl" />
            <Skeleton className="h-52 w-[265px] shrink-0 rounded-2xl" />
          </div>
        ) : !subjects.length ? (
          <Card className="flex items-center justify-between gap-3 p-4">
            <p className="text-sm text-ink2">Set your exam to see subjects and chapters here.</p>
            <Link href="/onboarding" className="btn-xs btn-primary shrink-0">Set up</Link>
          </Card>
        ) : (
          <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
            {subjects.slice(0, 8).map((s, i) => {
              const style = SUBJECT_STYLE[i % SUBJECT_STYLE.length];
              const Icon = style.icon;
              const next = s.topics.find((t) => !["learning", "revised", "mastered"].includes(t.status)) ?? s.topics[0];
              const chapterNo = next ? s.topics.findIndex((t) => t.id === next.id) + 1 : 1;
              return (
                <article key={s.subject} className="card w-[265px] shrink-0 snap-start overflow-hidden p-0">
                  <div className={cn("h-1.5 w-full", style.bar)} />
                  <div className="space-y-2 p-3.5">
                    <div className="flex items-center gap-2">
                      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", style.soft, style.text)}>
                        <Icon size={17} />
                      </span>
                      <h3 className="min-w-0 flex-1 truncate font-display text-[0.95rem] font-bold">{s.subject}</h3>
                      {s.pyq ? <span className="badge shrink-0">{s.pyq} PYQ</span> : null}
                    </div>
                    <p className="text-[0.6875rem] text-ink3">
                      {s.total} topics · {s.done} done · {s.coverage}% covered
                    </p>
                    <div className="rounded-xl bg-surface2 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="badge shrink-0">CH {chapterNo}</span>
                        <p className="truncate text-xs font-semibold">{next?.topic ?? "All chapters done"}</p>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Meter value={s.coverage} />
                        <span className="shrink-0 text-[0.625rem] font-semibold text-ink3">{s.done}/{s.total}</span>
                      </div>
                    </div>
                    <Link
                      href={next ? `/practice/quiz?topic=${encodeURIComponent(next.topic)}` : "/syllabus"}
                      className="btn-sm btn-primary w-full"
                    >
                      Start Chapter <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Practice shortcuts. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {practice.map((a) => {
          const Icon = a.Icon;
          return (
            <Link key={a.href} href={a.href} className={cn("rounded-2xl border p-3 transition hover:shadow-card", a.card)}>
              <span className={cn("grid h-9 w-9 place-items-center rounded-xl", a.iconWrap)}>
                <Icon size={18} />
              </span>
              <p className="mt-2 text-sm font-bold leading-tight">{a.label}</p>
              <p className="text-[0.6875rem] text-ink3">{a.hint}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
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
                <div className="flex items-center gap-3">
                  <Ring value={d.accuracy30} size={72} stroke={7} tone={d.week.accuracy >= 60 ? "good" : "brand"} />
                  <div className="min-w-0 flex-1">
                    <Sparkline data={trendPoints} label="Accuracy over the last 30 days" tone={d.week.accuracy >= 60 ? "good" : "brand"} />
                  </div>
                </div>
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
