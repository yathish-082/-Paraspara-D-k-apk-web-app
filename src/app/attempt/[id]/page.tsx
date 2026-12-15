"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, Disclosure, EmptyState, ErrorNote, Meter, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import { AccuracyBar, ScoreDial } from "@/components/charts";
import { ReportQuestionSheet } from "@/components/report-sheet";
import {
  ArrowRight, BoltIcon, CardsIcon, ChartIcon, CheckIcon, ClockIcon, DownloadIcon, FlagIcon, RefreshIcon,
  SparklesIcon, TargetIcon, TrophyIcon, WarningIcon, XIcon,
} from "@/components/icons";
import { clock, fmtDate, fmtDateTime, minutesLabel, pct, useApi, cn } from "@/lib/client";

type ReviewQuestion = {
  index: number;
  id: string;
  type: string;
  stem: string;
  options: string[];
  answer: string | null;
  chosen: string | null;
  correct: boolean;
  status: "correct" | "wrong" | "skipped";
  explanation: string | null;
  sourceRef: string | null;
  sourceUrl: string | null;
  isPyq: boolean;
  needsReview: boolean;
  subject: string;
  topic: string;
  difficulty: string;
  timeMs: number;
  marked: boolean;
  examId: string | null;
  paper: string | null;
  year: number | null;
  shift: string | null;
};

type Group = { total: number; correct: number; wrong: number; skipped: number; accuracy: number; timeMs: number };

type Payload = {
  attempt: {
    id: string;
    quiz_id: string | null;
    mock_test_id: string | null;
    kind: "quiz" | "mock";
    exam_id: string | null;
    exam_name: string | null;
    title: string;
    mode: string | null;
    started_at: string | null;
    submitted_at: string;
    duration_sec: number;
    score: number;
    max_score: number;
    correct: number;
    wrong: number;
    skipped: number;
    negative: number;
    accuracy: number;
    markedCount: number;
    meta: Record<string, any>;
  };
  questions: ReviewQuestion[];
  rank: { rank: number; total: number; percentile: number | null; note: string } | null;
  cutoff: { value: number; year: number; category: string; vacancies: number | null; verified: boolean; note: string } | null;
  mistakes: { questionId: string; reason: string }[];
  bySubject: Record<string, Group>;
  byTopic: Record<string, Group>;
};

type Filter = "all" | "wrong" | "skipped" | "correct";

const REASON_LABEL: Record<string, string> = {
  concept: "Concept gap",
  silly: "Silly slip",
  time: "Time pressure",
  skipped: "Skipped",
};

export default function AttemptPage() {
  return (
    <AppShell title="Results" wide>
      <Review />
    </AppShell>
  );
}

function Review() {
  const { id } = useParams<{ id: string }>();
  const data = useApi<Payload>(`/api/attempts/${id}`);
  const flash = useFlash();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportStem, setReportStem] = useState("");

  const questions = data.data?.questions ?? [];

  const filtered = useMemo(() => {
    if (filter === "all") return questions;
    return questions.filter((q) => q.status === filter);
  }, [questions, filter]);

  const subjects = useMemo(
    () =>
      Object.entries(data.data?.bySubject ?? {})
        .map(([name, g]) => ({ name, ...g }))
        .sort((a, b) => a.accuracy - b.accuracy),
    [data.data],
  );

  const topics = useMemo(
    () =>
      Object.entries(data.data?.byTopic ?? {})
        .map(([name, g]) => ({ name, ...g }))
        .filter((t) => t.total >= 1)
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 8),
    [data.data],
  );

  const mistakeMap = useMemo(
    () => new Map((data.data?.mistakes ?? []).map((m) => [m.questionId, m.reason])),
    [data.data],
  );

  if (data.loading) return <PageSkeleton />;
  if (data.error) {
    const notReady = /not been submitted/i.test(data.error);
    return (
      <EmptyState
        icon={<TargetIcon size={24} />}
        title={notReady ? "This attempt is still open" : "That attempt could not be opened"}
        body={
          notReady
            ? "Results appear here after you submit. Reopen the test and finish it, or start a fresh one."
            : data.error
        }
        action={{ label: notReady ? "Back to mock centre" : "Take a quiz", href: notReady ? "/mocks" : "/practice/quiz" }}
        secondary={{ label: "Go home", href: "/home" }}
      />
    );
  }

  const d = data.data!;
  const a = d.attempt;
  const total = a.correct + a.wrong + a.skipped;
  const attempted = a.correct + a.wrong;
  const avgSecPerQ = total ? a.duration_sec / total : 0;
  const weak = subjects.filter((s) => s.accuracy < 60).slice(0, 3);
  const strong = subjects.filter((s) => s.accuracy >= 75).slice(0, 2);

  const exportReview = () => {
    const lines: string[] = [
      `# ${a.title}`,
      "",
      `${a.exam_name ?? "Practice"} · submitted ${fmtDateTime(a.submitted_at)} · ${minutesLabel(Math.round(a.duration_sec / 60))}`,
      `Score ${a.score}/${a.max_score} · ${a.correct} correct, ${a.wrong} wrong, ${a.skipped} skipped · ${Math.round(a.accuracy)}% accuracy`,
      "",
    ];
    for (const q of d.questions) {
      lines.push(`## Q${q.index}. ${q.stem}`);
      q.options.forEach((opt, i) => lines.push(`- ${String.fromCharCode(65 + i)}. ${opt}`));
      lines.push(
        `- Your answer: ${q.chosen == null ? "not attempted" : String.fromCharCode(65 + Number(q.chosen))}`,
        `- Correct answer: ${q.answer == null ? "needs review" : String.fromCharCode(65 + Number(q.answer))}`,
        `- Result: ${q.status}`,
        q.explanation ? `- Why: ${q.explanation}` : "- Why: no explanation written yet",
        q.sourceRef ? `- Source: ${q.sourceRef}` : "",
        "",
      );
    }
    lines.push("---", "Generated by Paraspara Dīkṣā from your own attempt. Practice questions are not previous-year papers.");
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `${a.title.replace(/[^\w\- ]+/g, "").slice(0, 50) || "studyai-attempt"}-review.md`;
    el.click();
    URL.revokeObjectURL(url);
    flash.show("Review exported as Markdown.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={a.kind === "mock" ? "/mocks" : "/practice"} className="mb-1 inline-block text-xs font-bold text-brand">
            ← {a.kind === "mock" ? "Mock centre" : "Practice"}
          </Link>
          <h1 className="font-display text-[1.4rem] font-bold leading-tight sm:text-2xl">{a.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink3">
            <span className="font-semibold text-ink2">{a.exam_name ?? "Practice set"}</span>
            <span>· {fmtDateTime(a.submitted_at)}</span>
            <span>· {minutesLabel(Math.max(1, Math.round(a.duration_sec / 60)))}</span>
            {a.kind === "mock" ? <Pill tone="accent">Mock</Pill> : <Pill tone="neutral">Quiz</Pill>}
            {a.markedCount ? <span>· {a.markedCount} marked for review</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-sm btn-outline" onClick={exportReview}>
            <DownloadIcon size={15} /> Export
          </button>
          <button type="button" className="btn-sm btn-outline" onClick={() => window.print()}>
            Print
          </button>
          {a.quiz_id ? (
            <Link href={`/practice/quiz/${a.quiz_id}`} className="btn-sm btn-primary">
              <RefreshIcon size={15} /> Retake
            </Link>
          ) : (
            <Link href="/mocks" className="btn-sm btn-primary">
              <RefreshIcon size={15} /> New mock
            </Link>
          )}
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="flex flex-col items-center justify-center text-center">
          <ScoreDial score={a.score} max={a.max_score || total} />
          <p className="mt-2 font-display text-base font-bold">
            {Math.round(a.accuracy)}% accuracy
          </p>
          <p className="text-xs text-ink3">
            {a.correct} correct · {a.wrong} wrong · {a.skipped} skipped
          </p>
          <div className="mt-3 w-full">
            <AccuracyBar correct={a.correct} wrong={a.wrong} skipped={a.skipped} />
          </div>
          <div className="mt-3 grid w-full grid-cols-2 gap-2 text-left">
            <div className="rounded-lg bg-surface2 px-2.5 py-2">
              <div className="stat-label">Attempted</div>
              <div className="font-display text-base font-bold tabular-nums">{attempted}/{total}</div>
            </div>
            <div className="rounded-lg bg-surface2 px-2.5 py-2">
              <div className="stat-label">Per question</div>
              <div className="font-display text-base font-bold tabular-nums">{clock(Math.round(avgSecPerQ))}</div>
            </div>
          </div>
          {a.negative > 0 ? (
            <p className="mt-2 text-[0.6875rem] text-ink3">
              Negative marking −{a.negative} per wrong answer is already applied to the score.
            </p>
          ) : (
            <p className="mt-2 text-[0.6875rem] text-ink3">No negative marking on this set.</p>
          )}
        </Card>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Score" value={`${Math.round(a.score * 10) / 10}`} hint={`of ${a.max_score}`} tone="brand" icon={<TrophyIcon size={16} />} />
            <Stat label="Correct" value={a.correct} hint={`${pct(total ? (a.correct / total) * 100 : 0)} of paper`} tone="good" icon={<CheckIcon size={16} />} />
            <Stat label="Wrong" value={a.wrong} hint={a.negative > 0 ? `−${Math.round(a.wrong * a.negative * 10) / 10} marks` : "no penalty"} tone="bad" icon={<XIcon size={16} />} />
            <Stat label="Skipped" value={a.skipped} hint="zero marks" tone="warn" icon={<ClockIcon size={16} />} />
          </div>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold">Where you stand</h2>
                <p className="text-xs text-ink3">
                  {a.kind === "mock" ? "Rank and percentile across mock attempts on this exam." : "Quizzes do not have a rank — only mocks do."}
                </p>
              </div>
              {d.rank ? <Pill tone="brand">Rank {d.rank.rank} of {d.rank.total}</Pill> : <Pill tone="neutral">No rank</Pill>}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface2 p-3">
                <div className="stat-label">Rank</div>
                <div className="font-display text-lg font-bold tabular-nums">
                  {d.rank ? `#${d.rank.rank}` : "—"}
                </div>
                <p className="mt-0.5 text-[0.6875rem] text-ink3">{d.rank ? `of ${d.rank.total} submitted` : "Mocks only"}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface2 p-3">
                <div className="stat-label">Percentile</div>
                <div className="font-display text-lg font-bold tabular-nums">
                  {d.rank?.percentile != null ? `${d.rank.percentile}` : "—"}
                </div>
                <p className="mt-0.5 text-[0.6875rem] text-ink3">
                  {d.rank ? (d.rank.percentile == null ? "Needs 5+ mocks" : "among this exam's mocks") : "Mocks only"}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface2 p-3">
                <div className="stat-label">Indicative cut-off</div>
                <div className="font-display text-lg font-bold tabular-nums">
                  {d.cutoff ? d.cutoff.value : "—"}
                </div>
                <p className="mt-0.5 text-[0.6875rem] text-ink3">
                  {d.cutoff ? `${d.cutoff.category} · ${d.cutoff.year}` : "Not published"}
                </p>
              </div>
            </div>
            {d.rank?.note ? <p className="mt-2 text-xs text-ink3">{d.rank.note}</p> : null}
            {d.cutoff ? (
              <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
                <WarningIcon size={13} className="mt-0.5 shrink-0" /> {d.cutoff.note}
              </p>
            ) : null}
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 font-display text-base font-bold">By subject</h2>
          <p className="mb-3 text-xs text-ink3">Sorted weakest first. Anything under 60% goes into your next plan.</p>
          {subjects.length ? (
            <div className="space-y-3">
              {subjects.map((s) => (
                <div key={s.name}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate font-medium">{s.name}</span>
                    <span className={cn("shrink-0 text-xs font-bold tabular-nums", s.accuracy < 50 ? "text-bad" : s.accuracy < 70 ? "text-warn" : "text-good")}>
                      {Math.round(s.accuracy)}% · {s.correct}/{s.total}
                    </span>
                  </div>
                  <Meter value={s.accuracy} tone={s.accuracy < 50 ? "bad" : s.accuracy < 70 ? "warn" : "good"} />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink2">No subject breakdown for this attempt.</p>
          )}
        </Card>

        <Card>
          <h2 className="mb-1 font-display text-base font-bold">Topics to fix next</h2>
          <p className="mb-3 text-xs text-ink3">The weakest topics in this attempt, with a one-tap drill.</p>
          {topics.length ? (
            <div className="space-y-2">
              {topics.map((t) => (
                <div key={t.name} className="rounded-xl border border-line p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-semibold">{t.name}</p>
                    <span className={cn("shrink-0 text-xs font-bold tabular-nums", t.accuracy < 50 ? "text-bad" : t.accuracy < 70 ? "text-warn" : "text-good")}>
                      {Math.round(t.accuracy)}%
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <Meter value={t.accuracy} tone={t.accuracy < 50 ? "bad" : t.accuracy < 70 ? "warn" : "good"} />
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Link href={`/practice/quiz?topic=${encodeURIComponent(t.name)}`} className="btn-xs btn-primary">Practise</Link>
                    <Link href={`/practice/flashcards?topic=${encodeURIComponent(t.name)}`} className="btn-xs btn-outline">Cards</Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink2">No topic data — this set had no topic tags.</p>
          )}
        </Card>
      </div>

      {weak.length || strong.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {weak.length ? (
            <Card className="border-bad/30">
              <h2 className="mb-1.5 flex items-center gap-2 font-display text-base font-bold">
                <TargetIcon size={17} className="text-bad" /> Fix these first
              </h2>
              <ul className="space-y-1.5 text-sm text-ink2">
                {weak.map((w) => (
                  <li key={w.name} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{w.name}</span>
                    <Link href={`/practice/quiz?topic=${encodeURIComponent(w.name)}`} className="btn-xs btn-outline shrink-0">Drill</Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {strong.length ? (
            <Card className="border-good/30">
              <h2 className="mb-1.5 flex items-center gap-2 font-display text-base font-bold">
                <CheckIcon size={17} className="text-good" /> Holding up
              </h2>
              <ul className="space-y-1.5 text-sm text-ink2">
                {strong.map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{s.name}</span>
                    <span className="shrink-0 text-xs font-bold text-good">{Math.round(s.accuracy)}%</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink3">Keep these on a long review interval instead of re-reading them.</p>
            </Card>
          ) : null}
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Question review</h2>
            <p className="text-xs text-ink3">
              Every question, your answer, the key and the reason. Report anything wrong — it goes to a human queue.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              ["all", `All ${total}`],
              ["wrong", `Wrong ${a.wrong}`],
              ["skipped", `Skipped ${a.skipped}`],
              ["correct", `Correct ${a.correct}`],
            ] as [Filter, string][]).map(([f, label]) => (
              <button key={f} type="button" className={cn("chip", filter === f && "chip-active")} onClick={() => setFilter(f)} aria-pressed={filter === f}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {!filtered.length ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-5 text-center text-sm text-ink2">
            {filter === "wrong"
              ? "No wrong answers in this attempt. That is rare — try a harder mock to find the edge of what you know."
              : filter === "skipped"
                ? "Nothing was skipped. Good time discipline."
                : filter === "correct"
                  ? "No correct answers this time. Read the explanations below and retest the same topics."
                  : "No questions in this attempt."}
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {filtered.map((q) => {
              const isOpen = open === q.id;
              const reason = mistakeMap.get(q.id);
              const correctIndex = q.answer != null ? Number(q.answer) : -1;
              return (
                <div key={q.id} className={cn("rounded-xl border p-3.5", q.status === "correct" ? "border-good/30" : q.status === "wrong" ? "border-bad/30" : "border-line")}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[0.6875rem] font-bold text-ink2">Q{q.index}</span>
                    <Pill tone={q.status === "correct" ? "good" : q.status === "wrong" ? "bad" : "warn"}>
                      {q.status === "correct" ? "Correct" : q.status === "wrong" ? "Wrong" : "Skipped"}
                    </Pill>
                    <Pill tone="neutral">{q.subject}</Pill>
                    {q.topic ? <Pill tone="neutral">{q.topic}</Pill> : null}
                    {q.isPyq ? <span className="badge-pyq">PYQ</span> : <span className="badge-practice">Practice</span>}
                    {q.needsReview ? <Pill tone="warn">Needs review</Pill> : null}
                    <span className="ml-auto text-[0.6875rem] text-ink3">{clock(Math.round(q.timeMs / 1000))}</span>
                  </div>

                  <button type="button" className="mt-2 w-full text-left" onClick={() => setOpen(isOpen ? null : q.id)} aria-expanded={isOpen}>
                    <p className="text-sm font-semibold leading-6">{q.stem}</p>
                  </button>

                  {isOpen || filter !== "all" ? (
                    <div className="mt-2.5 space-y-1.5">
                      {q.options.map((opt, i) => {
                        const isCorrect = i === correctIndex;
                        const isChosen = q.chosen != null && Number(q.chosen) === i;
                        return (
                          <div
                            key={i}
                            className={cn(
                              "flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm",
                              isCorrect ? "border-good/50 bg-good-soft" : isChosen ? "border-bad/50 bg-bad-soft" : "border-line",
                            )}
                          >
                            <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.625rem] font-bold", isCorrect ? "bg-good text-white" : isChosen ? "bg-bad text-white" : "bg-surface2 text-ink2")}>
                              {String.fromCharCode(65 + i)}
                            </span>
                            <span className="flex-1 leading-5">{opt}</span>
                            {isCorrect ? <span className="shrink-0 text-[0.625rem] font-bold text-good">KEY</span> : null}
                            {isChosen && !isCorrect ? <span className="shrink-0 text-[0.625rem] font-bold text-bad">YOURS</span> : null}
                          </div>
                        );
                      })}

                      {q.answer == null ? (
                        <p className="flex items-start gap-1.5 rounded-lg bg-warn-soft px-2.5 py-2 text-xs text-warn">
                          <WarningIcon size={13} className="mt-0.5 shrink-0" /> This question has no verified key yet, so it was scored as skipped and flagged for review.
                        </p>
                      ) : q.explanation ? (
                        <div className="rounded-lg bg-surface2 px-2.5 py-2">
                          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink3">Why</p>
                          <p className="mt-0.5 whitespace-pre-line text-sm leading-6 text-ink2">{q.explanation}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-ink3">No explanation was written for this question yet.</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {q.sourceRef ? (
                          q.sourceUrl ? (
                            <a href={q.sourceUrl} target="_blank" rel="noreferrer" className="text-[0.6875rem] font-semibold text-brand underline">
                              {q.sourceRef}
                            </a>
                          ) : (
                            <span className="text-[0.6875rem] font-semibold text-brand">{q.sourceRef}</span>
                          )
                        ) : null}
                        {reason ? <span className="text-[0.6875rem] text-ink3">Logged as: {REASON_LABEL[reason] ?? reason}</span> : null}
                        <button
                          type="button"
                          className="ml-auto inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-ink3 hover:text-ink"
                          onClick={() => { setReportId(q.id); setReportStem(q.stem); }}
                        >
                          <FlagIcon size={12} /> Report a problem
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-[0.6875rem] text-ink3">Tap the question to see the options, the key and the explanation.</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/practice/mistakes" className="card flex items-center gap-3 p-3.5 transition hover:bg-surface2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-bad-soft text-bad"><TargetIcon size={18} /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Mistake notebook</p>
            <p className="truncate text-xs text-ink3">Label why and retest the set</p>
          </div>
        </Link>
        <Link href="/practice/flashcards" className="card flex items-center gap-3 p-3.5 transition hover:bg-surface2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><CardsIcon size={18} /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Review due cards</p>
            <p className="truncate text-xs text-ink3">Turn today's gaps into tomorrow's recall</p>
          </div>
        </Link>
        <Link href="/progress" className="card flex items-center gap-3 p-3.5 transition hover:bg-surface2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink"><ChartIcon size={18} /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Full analytics</p>
            <p className="truncate text-xs text-ink3">Trend, speed and weak topics</p>
          </div>
        </Link>
      </div>

      <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <p className="flex items-start gap-2">
          <SparklesIcon size={14} className="mt-0.5 shrink-0" />
          <span>
            {a.kind === "mock"
              ? "Rank compares only submitted mocks for this exam. Cut-offs are indicative — confirm the official notification for your category."
              : "Quiz scores feed topic mastery and the planner. They are not compared with other students."}
            {a.quiz_id ? " Retaking this set rebuilds the same questions in a new order." : ""}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <Link href="/home" className="btn-ghost"><BoltIcon size={15} /> Home</Link>
        <div className="flex flex-wrap gap-2">
          <Link href="/progress" className="btn-outline"><ChartIcon size={15} /> Progress</Link>
          <Link href={a.quiz_id ? `/practice/quiz/${a.quiz_id}` : "/mocks"} className="btn-primary">
            <RefreshIcon size={15} /> {a.quiz_id ? "Retake this set" : "Take another mock"} <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <ReportQuestionSheet
        open={Boolean(reportId)}
        onClose={() => setReportId(null)}
        questionId={reportId}
        questionStem={reportStem}
      />
    </div>
  );
}
