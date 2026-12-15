"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, EmptyState, ErrorNote, Meter, PageSkeleton, Pill, Stat } from "@/components/ui";
import {
  ArrowRight, CalendarIcon, ChartIcon, CheckIcon, ClockIcon, FlameIcon, InfoIcon, ShieldIcon, SparklesIcon,
  TargetIcon, TrophyIcon, UsersIcon, WarningIcon,
} from "@/components/icons";
import { fmtDate, fmtDateTime, minutesLabel, useApi, cn } from "@/lib/client";

type Payload = {
  notFound?: boolean;
  message?: string;
  student?: { name: string; plan: string };
  exam?: { name: string; examDate: string; daysLeft: number | null; dailyHours: number; level: string; diagnostic: number | null } | null;
  streak?: { current: number; longest: number; xp: number };
  last30Days?: { questions: number; correct: number; accuracy: number };
  thisWeek?: { attempts: number; accuracy: number; studyMinutes: number; planDone: number; planTotal: number };
  weak?: { subject: string; topic: string; accuracy: number; attempts: number }[];
  recentAttempts?: { title: string; accuracy: number; score: number; maxScore: number; date: string; breakdown: { correct: number; wrong: number; skipped: number } }[];
  conversation?: { title: string; prompts: string[] };
  privacy?: string;
};

export default function MentorPage() {
  const { token } = useParams<{ token: string }>();
  const data = useApi<Payload>(`/api/mentor/${encodeURIComponent(token)}`);

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-2.5 px-4">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-brand-ink"><SparklesIcon size={16} /></span>
          <span className="font-display text-base font-bold">StudyAI</span>
          <span className="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide text-brand">Mentor view</span>
          <span className="ml-auto inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-ink3"><ShieldIcon size={13} /> Read-only</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5">
        {data.loading ? (
          <PageSkeleton />
        ) : data.error ? (
          <ErrorNote message={data.error} onRetry={data.reload} />
        ) : !data.data || data.data.notFound ? (
          <EmptyState
            icon={<ShieldIcon size={24} />}
            title="This mentor link is not valid"
            body={data.data?.message ?? "Ask the student to share a fresh link from Profile → Mentor access. Old links stop working when a new one is generated."}
            action={{ label: "Go to StudyAI", href: "/" }}
          />
        ) : (
          <MentorView d={data.data} />
        )}
      </main>

      <footer className="mx-auto max-w-4xl px-4 pb-8 text-center text-[0.6875rem] leading-5 text-ink3">
        You are viewing a read-only progress snapshot shared by a student. No login, no personal contact details, no individual answers.
      </footer>
    </div>
  );
}

function MentorView({ d }: { d: Payload }) {
  const s = d.student!;
  const exam = d.exam;
  const streak = d.streak ?? { current: 0, longest: 0, xp: 0 };
  const l30 = d.last30Days ?? { questions: 0, correct: 0, accuracy: 0 };
  const week = d.thisWeek ?? { attempts: 0, accuracy: 0, studyMinutes: 0, planDone: 0, planTotal: 0 };
  const weak = d.weak ?? [];
  const attempts = d.recentAttempts ?? [];
  const planPct = week.planTotal ? Math.round((week.planDone / week.planTotal) * 100) : 0;
  const shared = d.privacy ?? "This link is read-only and revocable.";

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-brand">Progress snapshot for a mentor</p>
            <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight">{s.name}'s preparation</h1>
            <p className="mt-0.5 text-sm text-ink2">
              {exam ? (
                <>
                  {exam.name}
                  {exam.daysLeft != null ? ` · ${exam.daysLeft} days to go` : ""}
                  {exam.examDate ? ` · exam on ${fmtDate(exam.examDate, { day: "numeric", month: "short", year: "numeric" })}` : ""}
                </>
              ) : (
                "No exam selected yet"
              )}
            </p>
          </div>
          <Pill tone={s.plan === "pro" ? "accent" : "neutral"}>{s.plan === "pro" ? "Pro" : "Free"} plan</Pill>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Streak" value={`${streak.current}d`} hint={`best ${streak.longest}d`} tone="warn" icon={<FlameIcon size={16} />} />
          <Stat label="XP" value={Number(streak.xp ?? 0).toLocaleString("en-IN")} hint="all time" icon={<TrophyIcon size={16} />} />
          <Stat label="This week" value={minutesLabel(week.studyMinutes)} hint={`${week.attempts} test${week.attempts === 1 ? "" : "s"} submitted`} icon={<ClockIcon size={16} />} tone="brand" />
          <Stat
            label="30-day accuracy"
            value={l30.questions ? `${l30.accuracy}%` : "—"}
            hint={l30.questions ? `${l30.correct}/${l30.questions} questions` : "no answers yet"}
            tone={l30.accuracy >= 60 ? "good" : l30.questions ? "warn" : "default"}
            icon={<TargetIcon size={16} />}
          />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold"><WarningIcon size={16} className="text-bad" /> Topics to focus on together</h2>
            <p className="mb-3 text-xs text-ink3">Only topics with at least 2 attempts and accuracy under 60% appear here.</p>
            {weak.length ? (
              <div className="space-y-2.5">
                {weak.map((w) => (
                  <div key={`${w.subject}-${w.topic}`} className="rounded-xl border border-line p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold">{w.topic}</p>
                      <span className={cn("shrink-0 text-xs font-bold tabular-nums", w.accuracy < 45 ? "text-bad" : "text-warn")}>{Math.round(w.accuracy)}%</span>
                    </div>
                    <p className="truncate text-[0.625rem] text-ink3">{w.subject} · {w.attempts} attempts</p>
                    <div className="mt-1.5">
                      <Meter value={w.accuracy} tone={w.accuracy < 45 ? "bad" : "warn"} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-sm font-semibold">No confirmed weak topics</p>
                <p className="mx-auto mt-0.5 max-w-xs text-xs leading-5 text-ink3">
                  Either accuracy is holding at 60% or above, or there are not yet two attempts in a topic. Ask for a 20-question timed set this week to get a clearer signal.
                </p>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold"><ChartIcon size={16} /> Recent tests</h2>
            <p className="mb-3 text-xs text-ink3">The last {attempts.length || "few"} submitted quizzes and mocks. Individual answers stay private.</p>
            {attempts.length ? (
              <div className="space-y-1.5">
                {attempts.map((a, i) => (
                  <div key={i} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5">
                    <span className={cn(
                      "grid h-9 w-11 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums",
                      a.accuracy >= 70 ? "bg-good-soft text-good" : a.accuracy >= 50 ? "bg-warn-soft text-warn" : "bg-bad-soft text-bad",
                    )}>
                      {Math.round(a.accuracy)}%
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{a.title}</p>
                      <p className="text-[0.625rem] text-ink3">
                        {fmtDateTime(a.date)} · {a.breakdown.correct} right · {a.breakdown.wrong} wrong · {a.breakdown.skipped} skipped
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-ink2">{a.score}/{a.maxScore}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-sm font-semibold">No tests submitted yet</p>
                <p className="mx-auto mt-0.5 max-w-xs text-xs text-ink3">Once {s.name} submits a quiz or mock, the score and topic breakdown will appear here.</p>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><CheckIcon size={16} /> Plan followed this week</h2>
            <div className="flex items-end justify-between gap-2">
              <span className="font-display text-2xl font-bold tabular-nums text-brand">{planPct}%</span>
              <span className="text-xs text-ink3">{week.planDone} of {week.planTotal} sessions ticked</span>
            </div>
            <div className="mt-2"><Meter value={planPct} tone={planPct >= 70 ? "good" : planPct >= 40 ? "warn" : "bad"} /></div>
            <p className="mt-2 text-xs leading-5 text-ink3">
              {week.planTotal === 0
                ? "No sessions are scheduled for this week yet. Encourage a re-plan from today's date."
                : planPct >= 70
                  ? "The plan is being followed. Keep the check-in short: one weak topic, one concrete target."
                  : "More sessions were skipped than ticked. Ask what got in the way before adding more hours."}
            </p>
          </Card>

          {d.conversation?.prompts?.length ? (
            <Card>
              <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold"><UsersIcon size={16} /> {d.conversation.title}</h2>
              <p className="mb-2 text-xs text-ink3">Pick one — good mentoring asks, it does not lecture.</p>
              <ul className="space-y-1.5">
                {d.conversation.prompts.map((p, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-lg bg-surface2 px-2.5 py-2 text-sm leading-6 text-ink2">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.625rem] font-bold text-brand">{i + 1}</span>
                    {p}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {exam ? (
            <Card>
              <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><CalendarIcon size={16} /> Study context</h2>
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2"><dt className="text-ink3">Exam</dt><dd className="font-semibold">{exam.name}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-ink3">Days left</dt><dd className="font-semibold tabular-nums">{exam.daysLeft ?? "—"}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-ink3">Planned hours</dt><dd className="font-semibold tabular-nums">{exam.dailyHours}h / day</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-ink3">Baseline</dt><dd className="font-semibold capitalize">{exam.level}</dd></div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink3">Diagnostic</dt>
                  <dd className="font-semibold tabular-nums">{exam.diagnostic != null ? `${exam.diagnostic}%` : "not taken"}</dd>
                </div>
              </dl>
            </Card>
          ) : null}

          <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <ShieldIcon size={14} className="mt-0.5 shrink-0" /> {shared}
            </p>
          </div>

          <div className="rounded-2xl border border-brand/25 bg-brand-soft/50 p-3.5">
            <p className="flex items-start gap-2 text-xs leading-5 text-brand">
              <InfoIcon size={14} className="mt-0.5 shrink-0" />
              Scores and cut-off comparisons on StudyAI are practice indicators, not predictions of an official result.
            </p>
            <Link href="/" className="btn-sm btn-outline mt-2.5 w-full">
              <SparklesIcon size={14} /> What is StudyAI? <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
