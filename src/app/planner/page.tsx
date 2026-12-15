"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Field, PageSkeleton, Pill, Sheet, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BoltIcon, CalendarIcon, CheckIcon, ClockIcon, PauseIcon, PlayIcon, RefreshIcon, TargetIcon,
  WarningIcon, NoteIcon, TrophyIcon,
} from "@/components/icons";
import { ApiError, clock, fmtDate, minutesLabel, patch, post, put, useApi, cn } from "@/lib/client";

type PlanItem = {
  id: string;
  date: string;
  slot: string | null;
  kind: string;
  title: string;
  subject: string | null;
  topic: string | null;
  minutes: number;
  status: "pending" | "done" | "missed" | "moved";
  order_idx: number;
};

type Day = { date: string; items: PlanItem[]; minutes: number; done: number; total: number };

type Payload = {
  plan: { id: string; startDate: string; examDate: string | null; hoursPerDay: number; version: number; autoReplanned: boolean } | null;
  profile: { examId: string; examName: string; examDate: string | null; dailyHours: number } | null;
  daysLeft: number | null;
  calendar: Day[];
  today: Day;
  overdue: PlanItem[];
  overdueCount: number;
  banner: string | null;
};

const KIND_META: Record<string, { label: string; tone: "brand" | "good" | "warn" | "neutral" | "accent"; href: (i: PlanItem) => string }> = {
  study: { label: "Study", tone: "brand", href: (i) => `/library?q=${encodeURIComponent(i.topic ?? "")}` },
  revision: { label: "Revise", tone: "warn", href: () => "/practice/flashcards" },
  practice: { label: "Practice", tone: "neutral", href: (i) => `/practice/quiz?topic=${encodeURIComponent(i.topic ?? "")}` },
  test: { label: "Test", tone: "accent", href: () => "/mocks" },
  break: { label: "Break", tone: "neutral", href: () => "/planner" },
};

export default function PlannerPage() {
  return (
    <AppShell title="Planner">
      <Planner />
    </AppShell>
  );
}

function Planner() {
  const data = useApi<Payload>("/api/plan?days=21");
  const flash = useFlash();
  const [busy, setBusy] = useState<string | null>(null);
  const [moveItem, setMoveItem] = useState<PlanItem | null>(null);
  const [showAll, setShowAll] = useState(false);

  const replan = async () => {
    setBusy("replan");
    try {
      await post("/api/plan", { action: "replan" });
      flash.show("Plan rebuilt around what is still open. Nothing completed was lost.");
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not re-plan. Try again.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const setStatus = async (item: PlanItem, status: "pending" | "done") => {
    setBusy(item.id);
    try {
      await patch("/api/plan", { itemId: item.id, status });
      flash.show(status === "done" ? "Session logged. That is real progress." : "Moved back to pending.");
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not update that session.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const move = async (item: PlanItem, date: string) => {
    setBusy(item.id);
    try {
      await patch("/api/plan", { itemId: item.id, date });
      flash.show(`Moved to ${fmtDate(date, { weekday: "short", day: "numeric", month: "short" })}.`);
      setMoveItem(null);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not move that session.", "bad");
    } finally {
      setBusy(null);
    }
  };

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;

  const d = data.data!;

  if (!d.profile?.examDate) {
    return (
      <EmptyState
        icon={<CalendarIcon size={24} />}
        title="Set an exam date to build a plan"
        body="The planner counts backwards from the exam date and fills each day with study, revision, practice and a weekly test. It cannot do that without a finish line."
        action={{ label: "Set up my exam", href: "/onboarding" }}
        secondary={{ label: "Back home", href: "/home" }}
      />
    );
  }

  const today = d.today;
  const days = d.calendar;
  const visible = showAll ? days : days.slice(0, 10);
  const future = days.filter((day) => day.date > today.date);
  const weekMinutes = days.slice(0, 7).reduce((s, day) => s + day.minutes, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Study planner</h1>
          <p className="mt-0.5 text-sm text-ink2">
            {d.profile.examName} · {d.daysLeft ?? "—"} days left · {d.profile.dailyHours}h/day · version {d.plan?.version ?? 1}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-sm btn-outline" onClick={replan} disabled={busy !== null}>
            <RefreshIcon size={15} /> {busy === "replan" ? "Re-planning…" : "Re-plan"}
          </button>
          <Link href="/practice/quiz" className="btn-sm btn-primary">
            <BoltIcon size={15} /> Quick quiz
          </Link>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      {d.banner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-warn">
            <WarningIcon size={16} /> {d.banner}
          </p>
          <button type="button" className="btn-xs btn-outline" onClick={replan} disabled={busy !== null}>
            Move them forward <ArrowRight size={12} />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Today" value={`${today.done}/${today.total}`} hint={minutesLabel(today.minutes) + " planned"} icon={<TargetIcon size={16} />} tone="brand" />
        <Stat label="This week" value={minutesLabel(weekMinutes)} hint="planned" icon={<ClockIcon size={16} />} />
        <Stat label="Open sessions" value={d.overdueCount} hint={d.overdueCount ? "from earlier days" : "all clear"} tone={d.overdueCount ? "warn" : "good"} icon={<WarningIcon size={16} />} />
        <Stat label="Days left" value={d.daysLeft ?? "—"} hint="to the exam" icon={<CalendarIcon size={16} />} tone={d.daysLeft != null && d.daysLeft < 30 ? "bad" : "default"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-3">
          {d.overdueCount ? (
            <Card className="border-warn/40">
              <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold">
                <WarningIcon size={17} className="text-warn" /> Still open from before
              </h2>
              <div className="space-y-2">
                {d.overdue.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface2 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{item.title}</p>
                      <p className="text-[0.6875rem] text-ink3">{fmtDate(item.date, { weekday: "short", day: "numeric", month: "short" })} · {item.minutes} min</p>
                    </div>
                    <button type="button" className="btn-xs btn-outline shrink-0" onClick={() => setMoveItem(item)}>
                      Move
                    </button>
                    <button type="button" className="btn-xs btn-ghost shrink-0" onClick={() => setStatus(item, "done")} disabled={busy === item.id}>
                      <CheckIcon size={12} /> Did it
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Next days</h2>
            <span className="text-xs text-ink3">Tick a session when you finish it</span>
          </div>

          {!days.length ? (
            <EmptyState
              icon={<CalendarIcon size={24} />}
              title="The calendar is empty"
              body="Build the plan from today's date. If the plan was cleared, re-planning regenerates it from the syllabus and your mastery data."
              action={{ label: "Build my plan", onClick: replan }}
            />
          ) : (
            <div className="space-y-2.5">
              {visible.map((day) => {
                const isToday = day.date === today.date;
                const isPast = day.date < today.date;
                return (
                  <div
                    key={day.date}
                    className={cn(
                      "card overflow-hidden p-0",
                      isToday && "border-brand/50 ring-1 ring-brand/20",
                    )}
                  >
                    <div className={cn("flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5", isToday ? "bg-brand-soft" : "bg-surface2/60")}>
                      <div className="flex items-center gap-2">
                        <span className={cn("grid h-9 w-9 place-items-center rounded-lg text-xs font-bold leading-none", isToday ? "bg-brand text-brand-ink" : "bg-surface text-ink2")}>
                          <span>{fmtDate(day.date, { day: "numeric" })}</span>
                        </span>
                        <div>
                          <p className="text-sm font-bold leading-tight">
                            {isToday ? "Today" : fmtDate(day.date, { weekday: "long" })}
                            {isPast ? <span className="ml-1.5 text-[0.625rem] font-semibold uppercase text-warn">past</span> : null}
                          </p>
                          <p className="text-[0.6875rem] text-ink3">
                            {fmtDate(day.date, { day: "numeric", month: "short" })} · {minutesLabel(day.minutes)} · {day.done}/{day.total} done
                          </p>
                        </div>
                      </div>
                      {day.total ? (
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          {day.items.map((i) => (
                            <span key={i.id} className={cn("h-2 w-5 rounded-full", i.status === "done" ? "bg-good" : i.status === "pending" ? "bg-line" : "bg-warn")} />
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="divide-y divide-line">
                      {day.items.length ? (
                        day.items.map((item) => {
                          const meta = KIND_META[item.kind] ?? KIND_META.study;
                          const done = item.status === "done";
                          return (
                            <div key={item.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
                              <button
                                type="button"
                                className={cn(
                                  "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition",
                                  done ? "border-good bg-good text-white" : "border-line text-transparent hover:border-brand",
                                )}
                                aria-label={done ? `Mark ${item.title} as not done` : `Mark ${item.title} as done`}
                                aria-pressed={done}
                                disabled={busy === item.id}
                                onClick={() => setStatus(item, done ? "pending" : "done")}
                              >
                                <CheckIcon size={13} />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Pill tone={meta.tone}>{meta.label}</Pill>
                                  <span className="text-[0.625rem] font-semibold text-ink3">{item.minutes} min</span>
                                  {item.slot ? <span className="text-[0.625rem] text-ink3">· {item.slot}</span> : null}
                                </div>
                                <p className={cn("mt-0.5 text-sm font-semibold leading-5", done && "line-through opacity-65")}>{item.title}</p>
                                {item.topic ? <p className="truncate text-[0.6875rem] text-ink3">{item.subject} · {item.topic}</p> : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <Link href={meta.href(item)} className="btn-xs btn-outline hidden sm:inline-flex">Open</Link>
                                <button type="button" className="btn-xs btn-ghost" aria-label={`Move ${item.title} to another day`} onClick={() => setMoveItem(item)}>
                                  <CalendarIcon size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="px-3.5 py-3 text-sm text-ink3">
                          No sessions.{" "}
                          <button type="button" className="font-semibold text-brand underline" onClick={replan}>
                            Re-plan
                          </button>{" "}
                          to fill this day, or take a quiz.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {days.length > 10 ? (
            <button type="button" className="btn-outline w-full" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show the next ten days" : `Show all ${days.length} days`}
            </button>
          ) : null}

          <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <RefreshIcon size={14} className="mt-0.5 shrink-0" />
              The plan re-balances when you miss days: open sessions move into the next three days and revision gets
              priority. Completed sessions are never deleted.
            </p>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <FocusTimer />

          <Card>
            <h2 className="mb-1.5 font-display text-base font-bold">How the plan is built</h2>
            <ul className="space-y-2 text-sm text-ink2">
              {[
                `Syllabus weights for ${d.profile.examName}`,
                "Weak topics (under 58%) come first",
                "Revision every third day, one test a week",
                `${d.profile.dailyHours}h/day split into two or three blocks`,
              ].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <CheckIcon size={14} className="mt-0.5 shrink-0 text-good" /> {t}
                </li>
              ))}
            </ul>
            {future.length ? (
              <p className="mt-2 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] text-ink3">
                Next test: {fmtDate(future.find((f) => f.items.some((i) => i.kind === "test"))?.date ?? future[0].date, { weekday: "short", day: "numeric", month: "short" })}
              </p>
            ) : null}
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Link href="/progress" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <TrophyIcon size={16} className="shrink-0 text-brand" /> See progress
            </Link>
            <Link href="/mocks" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <TargetIcon size={16} className="shrink-0 text-brand" /> Take a mock
            </Link>
            <Link href="/syllabus" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <NoteIcon size={16} className="shrink-0 text-brand" /> Syllabus
            </Link>
            <Link href="/answer-writing" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <NoteIcon size={16} className="shrink-0 text-brand" /> Write an answer
            </Link>
          </div>
        </div>
      </div>

      <MoveSheet item={moveItem} onClose={() => setMoveItem(null)} onMove={move} busy={busy} />
    </div>
  );
}

function MoveSheet({
  item,
  onClose,
  onMove,
  busy,
}: {
  item: PlanItem | null;
  onClose: () => void;
  onMove: (item: PlanItem, date: string) => void;
  busy: string | null;
}) {
  const [date, setDate] = useState("");
  const min = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (item) setDate(item.date < min ? min : item.date);
  }, [item, min]);

  return (
    <Sheet
      open={Boolean(item)}
      onClose={onClose}
      title="Move this session"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!item || busy === item.id || !date} onClick={() => item && onMove(item, date)}>
            {item && busy === item.id ? "Moving…" : "Move session"}
          </button>
        </>
      }
    >
      <p className="text-sm text-ink2">{item?.title}</p>
      <Field label="New date" hint="Sessions can only move to today or later. Completed sessions stay where they are." htmlFor="move-date">
        <input id="move-date" type="date" className="input" min={min} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 3, 7].map((n) => {
          const d = new Date();
          d.setDate(d.getDate() + n);
          const value = d.toISOString().slice(0, 10);
          return (
            <button key={n} type="button" className="chip" onClick={() => setDate(value)}>
              +{n} day{n > 1 ? "s" : ""}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

const FOCUS_PRESETS = [
  { minutes: 25, label: "Pomodoro", hint: "25 + 5 break" },
  { minutes: 45, label: "Deep block", hint: "45 + 10 break" },
  { minutes: 60, label: "Long haul", hint: "60 + 15 break" },
];

function FocusTimer() {
  const flash = useFlash();
  const [preset, setPreset] = useState(25);
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [logging, setLogging] = useState(false);
  const startedAt = useRef<number>(0);
  const base = useRef<number>(25 * 60);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const left = Math.max(0, base.current - Math.round((Date.now() - startedAt.current) / 1000));
      setSeconds(left);
      if (left === 0) {
        setRunning(false);
        setFinished(true);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const start = (minutes = preset) => {
    base.current = minutes * 60;
    startedAt.current = Date.now();
    setSeconds(minutes * 60);
    setPreset(minutes);
    setFinished(false);
    setRunning(true);
  };

  const pause = () => {
    setRunning(false);
  };

  const resume = () => {
    startedAt.current = Date.now() - (base.current - seconds) * 1000;
    setRunning(true);
  };

  const reset = () => {
    setRunning(false);
    setFinished(false);
    setSeconds(preset * 60);
    base.current = preset * 60;
  };

  const log = useCallback(
    async (minutes: number, kind = "focus") => {
      setLogging(true);
      try {
        const res = await put<{ logged: number; streak: { current: number; xp: number } }>("/api/plan", { minutes, kind });
        flash.show(`${res.logged} minutes logged. +${Math.round(minutes / 5)} XP · ${res.streak.current}-day streak.`);
        reset();
      } catch (err) {
        flash.show(err instanceof ApiError ? err.message : "Could not log that session.", "bad");
      } finally {
        setLogging(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preset],
  );

  const progress = base.current > 0 ? 1 - seconds / base.current : 0;
  const size = 156;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  return (
    <Card className="text-center">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="font-display text-base font-bold">Focus timer</h2>
        <Pill tone={running ? "good" : finished ? "accent" : "neutral"}>
          {running ? "Running" : finished ? "Done" : "Ready"}
        </Pill>
      </div>
      <p className="mb-2 text-xs text-ink3">A logged block counts towards the plan and your streak.</p>

      {flash.node ? <div className="mb-2 text-left">{flash.node}</div> : null}

      <div className="relative mx-auto mb-2 grid place-items-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--surface2))" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={finished ? "rgb(var(--good))" : "rgb(var(--brand))"}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.001, progress) * c} ${c}`}
          />
        </svg>
        <div className="absolute text-center">
          <div className="font-display text-3xl font-bold tabular-nums">{clock(seconds)}</div>
          <div className="text-[0.6875rem] font-semibold text-ink3">{finished ? "Block finished" : `${preset} min block`}</div>
        </div>
      </div>

      <div className="mb-3 flex justify-center gap-1.5">
        {FOCUS_PRESETS.map((p) => (
          <button
            key={p.minutes}
            type="button"
            className={cn("chip text-[0.6875rem]", preset === p.minutes && "chip-active")}
            onClick={() => { if (!running) { setPreset(p.minutes); setSeconds(p.minutes * 60); base.current = p.minutes * 60; setFinished(false); } }}
            disabled={running}
            aria-pressed={preset === p.minutes}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {!running ? (
          finished ? (
            <button type="button" className="btn-primary btn-sm" onClick={() => log(preset)} disabled={logging}>
              <CheckIcon size={15} /> {logging ? "Logging…" : `Log ${preset} min`}
            </button>
          ) : seconds < preset * 60 ? (
            <button type="button" className="btn-primary btn-sm" onClick={resume}>
              <PlayIcon size={15} /> Resume
            </button>
          ) : (
            <button type="button" className="btn-primary btn-sm" onClick={() => start()}>
              <PlayIcon size={15} /> Start {preset} min
            </button>
          )
        ) : (
          <button type="button" className="btn-outline btn-sm" onClick={pause}>
            <PauseIcon size={15} /> Pause
          </button>
        )}
        <button type="button" className="btn-ghost btn-sm" onClick={reset} disabled={logging}>
          Reset
        </button>
      </div>

      <div className="mt-3 border-t border-line pt-2.5">
        <p className="text-[0.6875rem] text-ink3">Studied offline or away from the app?</p>
        <div className="mt-1.5 flex justify-center gap-1.5">
          {[30, 45, 60].map((m) => (
            <button key={m} type="button" className="btn-xs btn-outline" disabled={logging} onClick={() => log(m, "manual")}>
              +{m} min
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}
