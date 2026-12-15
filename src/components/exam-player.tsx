"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sheet, ErrorNote, Pill } from "./ui";
import { ReportQuestionSheet, } from "./report-sheet";
import {
  ArrowRight, CheckIcon, ChevronLeft, ChevronRight, ClockIcon, FlagIcon, GridIcon, InfoIcon, RefreshIcon,
  WarningIcon, XIcon,
} from "./icons";
import { ApiError, clock, post, cn } from "@/lib/client";

export type PlayerQuestion = {
  id: string;
  stem: string;
  options: string[];
  subject: string;
  topic: string;
  difficulty: string;
  isPyq?: boolean;
  needsReview?: boolean;
  type?: string;
  sourceRef?: string | null;
  sourceUrl?: string | null;
  answer?: string;
  explanation?: string;
};

type Answer = { chosen: string | null; timeMs: number; marked: boolean };

export function ExamPlayer({
  quizId,
  mockTestId,
  title,
  subtitle,
  timerMin,
  negative = 0,
  questions,
  practice,
  instructions = [],
  note,
  startHref = "/mocks",
}: {
  quizId?: string;
  mockTestId?: string;
  title: string;
  subtitle?: string;
  timerMin: number;
  negative?: number;
  questions: PlayerQuestion[];
  practice: boolean;
  instructions?: string[];
  note?: string | null;
  startHref?: string;
}) {
  const router = useRouter();
  const storageKey = `studyai:player:${quizId ?? mockTestId}`;
  const timed = timerMin > 0 && !practice;
  const [started, setStarted] = useState(!timed);
  const [index, setIndex] = useState(0);
  const [answers, setAnswersState] = useState<Record<string, Answer>>({});
  const answersRef = useRef<Record<string, Answer>>({});
  const setAnswers = useCallback((updater: (prev: Record<string, Answer>) => Record<string, Answer>) => {
    setAnswersState((prev) => {
      const next = updater(prev);
      answersRef.current = next;
      return next;
    });
  }, []);
  const [revealed, setRevealed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [remaining, setRemaining] = useState(timerMin * 60);
  const [hydrated, setHydrated] = useState(false);
  const [resumed, setResumed] = useState(false);
  const startRef = useRef<number>(Date.now());
  const qStart = useRef<number>(Date.now());
  const submittedRef = useRef(false);

  const q = questions[index];

  /* Restore an in-progress attempt after a network drop or app switch. */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { answers: Record<string, Answer>; index: number; remaining?: number };
        if (saved.answers && Object.keys(saved.answers).length) {
          answersRef.current = saved.answers;
          setAnswersState(saved.answers);
          setIndex(Math.max(0, Math.min(questions.length - 1, saved.index ?? 0)));
          setResumed(true);
        }
        if (timed && typeof saved.remaining === "number" && saved.remaining > 0) {
          setRemaining(saved.remaining);
        }
      }
    } catch {
      /* storage may be blocked */
    }
    setHydrated(true);
  }, [storageKey, questions.length, timed]);

  /* Persist on every change. */
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ answers, index, remaining }));
    } catch {
      /* ignore quota errors */
    }
  }, [answers, index, remaining, storageKey, hydrated]);

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current || submitting) return;
      submittedRef.current = true;
      setSubmitting(true);
      setError("");
      setConfirmOpen(false);
      const full: Record<string, Answer> = {};
      for (const question of questions) {
        full[question.id] = answersRef.current[question.id] ?? { chosen: null, timeMs: 0, marked: false };
      }
      try {
        const res = await post<{ attemptId: string }>("/api/attempts", {
          quizId: quizId ?? null,
          mockTestId: mockTestId ?? null,
          answers: full,
          durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
          startedAt: new Date(startRef.current).toISOString(),
        });
        try {
          localStorage.removeItem(storageKey);
        } catch {
          /* ignore */
        }
        router.push(`/attempt/${res.attemptId}`);
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        setError(err instanceof ApiError ? err.message : "Could not submit. Your answers are saved on this device — try again.");
        if (auto) setStarted(true);
      }
    },
    [questions, quizId, mockTestId, router, storageKey, submitting],
  );

  /* Countdown. */
  useEffect(() => {
    if (!started || !timed) return;
    startRef.current = Date.now() - (timerMin * 60 - remaining) * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round(timerMin * 60 - (Date.now() - startRef.current) / 1000));
      setRemaining(left);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, timed, timerMin]);

  useEffect(() => {
    if (started && timed && remaining === 0 && !submittedRef.current) {
      void submit(true);
    }
  }, [remaining, started, timed, submit]);

  /* Warn before closing a live test. */
  useEffect(() => {
    if (!started || practice) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [started, practice]);

  const answeredCount = useMemo(() => Object.values(answers).filter((a) => a.chosen != null).length, [answers]);
  const markedCount = useMemo(() => Object.values(answers).filter((a) => a.marked).length, [answers]);

  const choose = (value: string) => {
    if (!q || (practice && revealed)) return;
    setAnswers((prev) => ({
      ...prev,
      [q.id]: {
        chosen: value,
        timeMs: prev[q.id]?.timeMs || Math.max(0, Date.now() - qStart.current),
        marked: prev[q.id]?.marked ?? false,
      },
    }));
  };

  const go = (next: number) => {
    if (!q) return;
    const spent = Math.max(0, Date.now() - qStart.current);
    setAnswers((prev) => {
      const existing = prev[q.id];
      return {
        ...prev,
        [q.id]: {
          chosen: existing?.chosen ?? null,
          marked: existing?.marked ?? false,
          timeMs: existing && existing.timeMs > 0 ? existing.timeMs : spent,
        },
      };
    });
    qStart.current = Date.now();
    setIndex(Math.max(0, Math.min(questions.length - 1, next)));
    setRevealed(false);
  };

  const toggleMark = () => {
    if (!q) return;
    setAnswers((prev) => ({
      ...prev,
      [q.id]: {
        chosen: prev[q.id]?.chosen ?? null,
        timeMs: prev[q.id]?.timeMs ?? Math.max(0, Date.now() - qStart.current),
        marked: !(prev[q.id]?.marked ?? false),
      },
    }));
  };

  const clear = () => {
    if (!q) return;
    setAnswers((prev) => ({
      ...prev,
      [q.id]: { chosen: null, timeMs: prev[q.id]?.timeMs ?? 0, marked: prev[q.id]?.marked ?? false },
    }));
    setRevealed(false);
  };

  const status = (question: PlayerQuestion): "answered" | "marked" | "skipped" | "unseen" => {
    const a = answers[question.id];
    if (a?.marked) return "marked";
    if (a?.chosen != null) return "answered";
    if (a && a.timeMs > 0) return "skipped";
    return "unseen";
  };

  if (!hydrated) {
    return <div className="card p-6"><div className="skeleton h-6 w-2/3" /><div className="skeleton mt-4 h-40 w-full" /></div>;
  }

  /* ------------------------------- start screen ------------------------------- */
  if (!started) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link href={startHref} className="text-xs font-bold text-brand">← Leave and go back</Link>
        <div className="card overflow-hidden">
          <div className="bg-brand px-5 py-6 text-brand-ink">
            <p className="text-xs font-bold uppercase tracking-widest opacity-80">{practice ? "Practice test" : "Mock test"}</p>
            <h1 className="mt-1 font-display text-2xl font-bold leading-tight">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm opacity-85">{subtitle}</p> : null}
          </div>
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Questions", String(questions.length)],
                ["Time", timerMin ? `${timerMin} min` : "None"],
                ["Negative", negative > 0 ? `−${negative}` : "None"],
                ["Mode", "Exam"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-line bg-surface2 p-2.5">
                  <div className="stat-label">{k}</div>
                  <div className="font-display text-lg font-bold tabular-nums">{v}</div>
                </div>
              ))}
            </div>

            <ul className="space-y-2 text-sm text-ink2">
              {(instructions.length
                ? instructions
                : [
                    `${questions.length} questions${timerMin ? ` · ${timerMin} minutes` : ""}`,
                    negative > 0 ? `Negative marking: ${negative} mark per wrong answer` : "No negative marking",
                    "Answers auto-save on this device. If the network drops, reopen and continue.",
                    "Use the palette to jump, mark for review, or clear a response.",
                  ]
              ).map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckIcon size={15} className="mt-0.5 shrink-0 text-good" /> {line}
                </li>
              ))}
            </ul>

            {note ? (
              <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2.5 text-xs text-warn">
                <InfoIcon size={15} className="mt-0.5 shrink-0" /> {note}
              </p>
            ) : null}
            {resumed ? (
              <p className="flex items-start gap-2 rounded-xl bg-brand-soft px-3 py-2.5 text-xs text-brand">
                <RefreshIcon size={15} className="mt-0.5 shrink-0" /> We restored your saved answers on this device.
              </p>
            ) : null}

            <button
              type="button"
              className="btn-primary w-full"
              onClick={() => {
                startRef.current = Date.now();
                qStart.current = Date.now();
                setRemaining((r) => (r > 0 && r < timerMin * 60 ? r : timerMin * 60));
                setStarted(true);
              }}
            >
              I’m ready — start {timerMin ? `the ${timerMin}-minute timer` : "now"} <ArrowRight size={17} />
            </button>
            <p className="text-center text-xs text-ink3">
              The timer keeps running if you switch tabs. Submit before time runs out.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!q) {
    return (
      <div className="card p-6 text-center">
        <h2 className="font-display text-lg font-bold">This test has no questions</h2>
        <p className="mt-1 text-sm text-ink2">Go back and pick another paper or a shorter mock.</p>
        <Link href={startHref} className="btn-primary mt-3 inline-flex">Back</Link>
      </div>
    );
  }

  const chosen = answers[q.id]?.chosen ?? null;
  const correctIndex = practice && q.answer != null ? Number(q.answer) : -1;
  const isCorrect = revealed && chosen != null && Number(chosen) === correctIndex;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="sticky top-14 z-20 -mx-3 mb-4 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur sm:-mx-5 sm:px-5 lg:top-16">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="truncate text-[0.6875rem] text-ink3">
              {practice ? "Practice · instant feedback" : "Exam mode · answers at the end"} · Q{index + 1}/{questions.length}
            </p>
          </div>
          {timed ? (
            <span className={cn("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums", remaining <= 300 ? "bg-bad-soft text-bad" : "bg-surface2 text-ink")}>
              <ClockIcon size={15} /> {clock(remaining)}
            </span>
          ) : null}
          <button type="button" className="btn-sm btn-outline" onClick={() => setPaletteOpen(true)}>
            <GridIcon size={16} /> <span className="hidden sm:inline">Palette</span>
          </button>
          <button type="button" className="btn-sm btn-primary" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            Submit
          </button>
        </div>
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface2" aria-hidden="true">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
        </div>
      </div>

      {error ? <div className="mb-3"><ErrorNote message={error} onRetry={() => submit(false)} /></div> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_230px]">
        <div className="space-y-3">
          <div className="card p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[0.6875rem] font-bold text-ink2">Q{index + 1}</span>
              <Pill tone="brand">{q.subject}</Pill>
              <Pill tone="neutral">{q.topic}</Pill>
              <Pill tone="warn">{q.difficulty}</Pill>
              {q.isPyq ? <span className="badge-pyq">PYQ · official</span> : <span className="badge-practice">Practice</span>}
              {answers[q.id]?.marked ? <Pill tone="accent"><FlagIcon size={11} /> Marked</Pill> : null}
              <button
                type="button"
                className="ml-auto rounded-lg px-1.5 py-1 text-[0.6875rem] font-semibold text-ink3 hover:bg-surface2 hover:text-ink"
                onClick={() => setReportId(q.id)}
              >
                Report
              </button>
            </div>

            <p className="text-[1.0625rem] font-semibold leading-7">{q.stem}</p>

            <div className="mt-4 space-y-2">
              {q.options.map((opt, i) => {
                const selected = chosen === String(i);
                const showCorrect = revealed && i === correctIndex;
                const showWrong = revealed && selected && i !== correctIndex;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => choose(String(i))}
                    disabled={practice && revealed}
                    aria-pressed={selected}
                    className={cn("option", selected && "option-selected", showCorrect && "option-correct", showWrong && "option-wrong")}
                  >
                    <span className={cn("optkey", showCorrect && "border-good bg-good text-white", showWrong && "border-bad bg-bad text-white")}>
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="flex-1 text-sm leading-6">{opt}</span>
                    {showCorrect ? <CheckIcon size={17} className="mt-0.5 shrink-0 text-good" /> : null}
                    {showWrong ? <XIcon size={17} className="mt-0.5 shrink-0 text-bad" /> : null}
                  </button>
                );
              })}
            </div>

            {practice ? (
              revealed ? (
                <div className={cn("mt-3 rounded-xl border p-3", isCorrect ? "border-good/40 bg-good-soft" : chosen == null ? "border-line bg-surface2" : "border-bad/40 bg-bad-soft")}>
                  <p className={cn("text-sm font-bold", isCorrect ? "text-good" : chosen == null ? "text-ink2" : "text-bad")}>
                    {chosen == null ? "Not attempted" : isCorrect ? "Correct" : `Not quite — the answer is ${String.fromCharCode(65 + correctIndex)}`}
                  </p>
                  {q.explanation ? <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">{q.explanation}</p> : <p className="mt-1 text-xs text-ink3">No explanation was written for this question yet.</p>}
                  {q.sourceRef ? <p className="mt-1.5 text-[0.6875rem] font-semibold text-brand">{q.sourceRef}</p> : null}
                </div>
              ) : (
                <button type="button" className="btn-outline mt-3 w-full" disabled={chosen == null} onClick={() => setRevealed(true)}>
                  Check answer
                </button>
              )
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn-sm btn-outline" onClick={() => go(index - 1)} disabled={index === 0}>
              <ChevronLeft size={16} /> Previous
            </button>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn-sm btn-ghost" onClick={clear} disabled={chosen == null}>Clear</button>
              <button type="button" className={cn("btn-sm", answers[q.id]?.marked ? "btn-accent" : "btn-outline")} onClick={toggleMark}>
                <FlagIcon size={15} /> {answers[q.id]?.marked ? "Unmark" : "Mark for review"}
              </button>
              {index + 1 < questions.length ? (
                <button type="button" className="btn-sm btn-primary" onClick={() => go(index + 1)}>
                  Save & next <ChevronRight size={16} />
                </button>
              ) : (
                <button type="button" className="btn-sm btn-primary" onClick={() => setConfirmOpen(true)}>
                  Review & submit <ArrowRight size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="card sticky top-32 p-3">
            <Palette
              questions={questions}
              answers={answers}
              index={index}
              status={status}
              onJump={(i) => { setPaletteOpen(false); go(i); }}
              timer={timed ? remaining : null}
              answered={answeredCount}
              marked={markedCount}
            />
          </div>
        </aside>
      </div>

      <Sheet open={paletteOpen} onClose={() => setPaletteOpen(false)} title="Question palette">
        <Palette
          questions={questions}
          answers={answers}
          index={index}
          status={status}
          onJump={(i) => { setPaletteOpen(false); go(i); }}
          timer={timed ? remaining : null}
          answered={answeredCount}
          marked={markedCount}
        />
        <button type="button" className="btn-primary w-full" onClick={() => { setPaletteOpen(false); setConfirmOpen(true); }}>
          Review & submit
        </button>
      </Sheet>

      <Sheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit this test?"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>Keep working</button>
            <button type="button" className="btn-primary" onClick={() => submit(false)} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit for scoring"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-good-soft p-3"><div className="font-display text-xl font-bold text-good">{answeredCount}</div><div className="text-[0.6875rem] font-semibold text-ink2">answered</div></div>
          <div className="rounded-xl bg-accent-soft p-3"><div className="font-display text-xl font-bold text-accent-ink">{markedCount}</div><div className="text-[0.6875rem] font-semibold text-ink2">marked</div></div>
          <div className="rounded-xl bg-surface2 p-3"><div className="font-display text-xl font-bold">{questions.length - answeredCount}</div><div className="text-[0.6875rem] font-semibold text-ink2">unanswered</div></div>
        </div>
        <p className="text-sm text-ink2">
          Unanswered questions score zero. {negative > 0 ? `Each wrong answer deducts ${negative}; unanswered does not.` : "There is no negative marking on this test."}
        </p>
        {practice ? <p className="rounded-lg bg-surface2 p-2.5 text-xs text-ink3">You can retake this practice set as many times as you like.</p> : (
          <p className="flex items-start gap-2 rounded-lg bg-warn-soft p-2.5 text-xs text-warn">
            <WarningIcon size={14} className="mt-0.5 shrink-0" /> Once submitted, the attempt is final. You can review every answer afterwards.
          </p>
        )}
      </Sheet>

      <ReportQuestionSheet open={Boolean(reportId)} onClose={() => setReportId(null)} questionId={reportId} questionStem={q.stem} />
    </div>
  );
}

function Palette({
  questions,
  answers,
  index,
  status,
  onJump,
  timer,
  answered,
  marked,
}: {
  questions: PlayerQuestion[];
  answers: Record<string, Answer>;
  index: number;
  status: (q: PlayerQuestion) => "answered" | "marked" | "skipped" | "unseen";
  onJump: (i: number) => void;
  timer: number | null;
  answered: number;
  marked: number;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="stat-label">Questions</span>
        {timer != null ? <span className={cn("text-xs font-bold tabular-nums", timer <= 300 ? "text-bad" : "text-ink2")}>{clock(timer)}</span> : <span className="text-xs font-bold text-ink2">{answered}/{questions.length}</span>}
      </div>
      <div className="grid max-h-[52vh] grid-cols-5 gap-1.5 overflow-y-auto pr-1 lg:max-h-none">
        {questions.map((question, i) => {
          const s = status(question);
          return (
            <button
              key={question.id}
              type="button"
              onClick={() => onJump(i)}
              className={cn(
                "palette-dot",
                s === "answered" && "pal-answered",
                s === "marked" && "pal-marked",
                s === "skipped" && "pal-skipped",
                s === "unseen" && "pal-unseen",
                i === index && "pal-current",
              )}
              aria-label={`Question ${i + 1}, ${s}${answers[question.id]?.marked ? ", marked for review" : ""}`}
              aria-current={i === index ? "true" : undefined}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5 text-[0.625rem] font-semibold text-ink3">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-good" /> Answered</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-accent" /> Marked</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-bad" /> Visited</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded border border-line bg-surface" /> Unseen</span>
      </div>
      <div className="mt-2 text-[0.625rem] text-ink3">{marked} marked for review</div>
    </div>
  );
}
