"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, PageSkeleton, Pill, Stat } from "@/components/ui";
import {
  ArrowRight, BoltIcon, CardsIcon, CheckIcon, ClockIcon, MessageIcon, NoteIcon, PlayIcon, RefreshIcon,
  SparklesIcon, TargetIcon, WarningIcon, TrophyIcon, ChartIcon,
} from "@/components/icons";
import { relative, useApi, cn } from "@/lib/client";

type FlashStats = { cards: any[]; stats: { due: number; total: number; new: number; leeches: number; learning: number; reviewedToday: number }; mode: string };
type Mistakes = { mistakes: any[]; counts: Record<string, number>; total: number };
type Quizzes = { quizzes: { id: string; title: string; mode: string; created_at: string; size: number; last_attempt: string | null; source: string }[] };

export default function PracticePage() {
  return (
    <AppShell title="Practice">
      <PracticeHub />
    </AppShell>
  );
}

function PracticeHub() {
  const cards = useApi<FlashStats>("/api/flashcards?mode=due&limit=1");
  const mistakes = useApi<Mistakes>("/api/mistakes");
  const quizzes = useApi<Quizzes>("/api/quizzes?limit=8");

  if (cards.loading && mistakes.loading) return <PageSkeleton />;

  const s = cards.data?.stats;
  const m = mistakes.data;
  const unresolved = m?.total ?? 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Practice</h1>
        <p className="mt-0.5 text-sm text-ink2">
          Short sessions that target what you keep getting wrong. Four buttons on a card is a full review.
        </p>
      </div>

      {cards.error ? <ErrorNote message={cards.error} onRetry={cards.reload} /> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Due now" value={s?.due ?? 0} hint={`${s?.new ?? 0} new`} icon={<CardsIcon size={17} />} tone={s?.due ? "brand" : "default"} />
        <Stat label="Reviewed today" value={s?.reviewedToday ?? 0} hint="cards" icon={<CheckIcon size={17} />} tone="good" />
        <Stat label="Leeches" value={s?.leeches ?? 0} hint="need a rewrite" icon={<WarningIcon size={17} />} tone={s?.leeches ? "bad" : "default"} />
        <Stat label="Mistakes" value={unresolved} hint="unresolved" icon={<TargetIcon size={17} />} tone={unresolved ? "warn" : "default"} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/practice/flashcards" className="card group flex flex-col p-4 transition hover:border-brand/50 hover:shadow-pop">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand"><CardsIcon size={20} /></span>
            {s?.due ? <Pill tone="accent">{s.due} due</Pill> : <Pill tone="good">Clear</Pill>}
          </div>
          <h2 className="mt-2.5 font-display text-lg font-bold">Flashcards</h2>
          <p className="mt-0.5 flex-1 text-sm text-ink2">
            SM-2 spaced repetition. Cards you find hard come back sooner; easy ones disappear for weeks.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">
            {s?.due ? "Review now" : "Open deck"} <ArrowRight size={15} />
          </span>
        </Link>

        <Link href="/practice/quiz" className="card group flex flex-col p-4 transition hover:border-brand/50 hover:shadow-pop">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-ink"><SparklesIcon size={20} /></span>
            <Pill tone="brand">6 types</Pill>
          </div>
          <h2 className="mt-2.5 font-display text-lg font-bold">Quiz generator</h2>
          <p className="mt-0.5 flex-1 text-sm text-ink2">
            Build a set from the bank, a weak topic, or a chapter you just uploaded. Every question is verified before it is shown.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">
            Build a quiz <ArrowRight size={15} />
          </span>
        </Link>

        <Link href="/practice/mistakes" className="card group flex flex-col p-4 transition hover:border-brand/50 hover:shadow-pop">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-bad-soft text-bad"><TargetIcon size={20} /></span>
            {unresolved ? <Pill tone="bad">{unresolved} open</Pill> : <Pill tone="good">Clean</Pill>}
          </div>
          <h2 className="mt-2.5 font-display text-lg font-bold">Mistake notebook</h2>
          <p className="mt-0.5 flex-1 text-sm text-ink2">
            Every wrong or skipped question, grouped by why: concept, silly slip, time pressure or skipped.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">
            {unresolved ? "Work through them" : "See the method"} <ArrowRight size={15} />
          </span>
        </Link>

        <Link href="/practice/doubt" className="card group flex flex-col p-4 transition hover:border-brand/50 hover:shadow-pop">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-good-soft text-good"><MessageIcon size={20} /></span>
            <Pill tone="neutral">Grounded</Pill>
          </div>
          <h2 className="mt-2.5 font-display text-lg font-bold">Doubt solver</h2>
          <p className="mt-0.5 flex-1 text-sm text-ink2">
            Ask a stuck question. It shows the method and the source page, not a confident guess.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">
            Ask a doubt <ArrowRight size={15} />
          </span>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold">Recent quizzes</h2>
            <Link href="/practice/quiz" className="text-xs font-bold text-brand">New</Link>
          </div>
          {quizzes.loading ? (
            <div className="space-y-2"><div className="skeleton h-12 w-full" /><div className="skeleton h-12 w-full" /></div>
          ) : quizzes.error ? (
            <ErrorNote message={quizzes.error} onRetry={quizzes.reload} />
          ) : !quizzes.data?.quizzes.length ? (
            <div className="rounded-xl border border-dashed border-line p-4 text-center">
              <p className="text-sm font-semibold">No quizzes yet</p>
              <p className="mt-0.5 text-xs text-ink3">A 10-question set takes about 6 minutes.</p>
              <Link href="/practice/quiz" className="btn-sm btn-primary mt-2.5">Build the first one</Link>
            </div>
          ) : (
            <div className="space-y-1.5">
              {quizzes.data.quizzes.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{q.title}</p>
                    <p className="text-xs text-ink3">
                      {q.size} questions · {q.mode} · {relative(q.created_at)}
                      {q.last_attempt ? " · attempted" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {q.last_attempt ? <Link href={`/attempt/${q.last_attempt}`} className="btn-xs btn-outline">Review</Link> : null}
                    <Link href={`/practice/quiz/${q.id}`} className="btn-xs btn-primary">{q.last_attempt ? "Retake" : "Start"}</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-display text-base font-bold">More ways to practise</h2>
            <div className="space-y-1.5">
              {[
                { href: "/current-affairs", icon: BoltIcon, label: "Daily current-affairs quiz", hint: "5 minutes" },
                { href: "/answer-writing", icon: NoteIcon, label: "Answer writing with a rubric", hint: "Mains" },
                { href: "/mocks", icon: TrophyIcon, label: "Exam-pattern mock test", hint: "Timed" },
                { href: "/progress", icon: ChartIcon, label: "See what to fix next", hint: "Analytics" },
              ].map((x) => {
                const Icon = x.icon;
                return (
                  <Link key={x.href} href={x.href} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 hover:bg-surface2">
                    <Icon size={17} className="shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 text-sm font-semibold">{x.label}</span>
                    <span className="shrink-0 text-[0.6875rem] font-semibold uppercase tracking-wide text-ink3">{x.hint}</span>
                  </Link>
                );
              })}
            </div>
          </Card>

          <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <RefreshIcon size={14} className="mt-0.5 shrink-0" />
              Every attempt updates topic mastery with an exponential moving accuracy, so one bad day does not define a topic — and one lucky guess does not clear it.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
