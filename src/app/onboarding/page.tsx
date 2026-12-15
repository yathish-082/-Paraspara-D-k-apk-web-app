"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, ErrorNote, Field, Meter, PageSkeleton, Pill } from "@/components/ui";
import { ArrowRight, CheckIcon, SparklesIcon, TargetIcon, CalendarIcon, ClockIcon, RefreshIcon } from "@/components/icons";
import { ApiError, fetchMe, invalidateMe, post, useApi, cn } from "@/lib/client";

type Exam = {
  id: string;
  name: string;
  short: string;
  family: string;
  state: string | null;
  papers: { id: string; name: string }[];
  subjects: string[];
};
type Lang = { code: string; label: string; native: string };
type DiagnosticQ = { id: string; stem: string; options: string[]; subject: string; topic: string; difficulty: string };
type Grade = {
  correct: number;
  total: number;
  accuracy: number;
  level: "beginner" | "intermediate" | "advanced";
  bySubject: { subject: string; accuracy: number; total: number }[];
  weak: string[];
  strong: string[];
};

const HOURS = [1, 2, 3, 4, 5, 6, 8];

function todayPlus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function OnboardingPage() {
  return (
    <AppShell title="Set up your plan">
      <Onboarding />
    </AppShell>
  );
}

function Onboarding() {
  const router = useRouter();
  const meta = useApi<{ exams: Exam[]; languages: Lang[]; totalQuestions: number }>("/api/onboarding");
  const [step, setStep] = useState(0);
  const [family, setFamily] = useState("All");
  const [query, setQuery] = useState("");
  const [examId, setExamId] = useState("");
  const [paperId, setPaperId] = useState("");
  const [examDate, setExamDate] = useState(todayPlus(120));
  const [dailyHours, setDailyHours] = useState(3);
  const [language, setLanguage] = useState("en");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const exams = meta.data?.exams ?? [];
  const families = useMemo(() => ["All", ...Array.from(new Set(exams.map((e) => e.family)))], [exams]);
  const filtered = useMemo(
    () =>
      exams.filter(
        (e) =>
          (family === "All" || e.family === family) &&
          (!query || `${e.name} ${e.short} ${e.state ?? ""}`.toLowerCase().includes(query.toLowerCase())),
      ),
    [exams, family, query],
  );
  const exam = exams.find((e) => e.id === examId) ?? null;

  useEffect(() => {
    if (meta.data && !language) setLanguage("en");
  }, [meta.data, language]);

  const chooseExam = (e: Exam) => {
    setExamId(e.id);
    setPaperId(e.papers[0]?.id ?? "");
  };

  if (meta.loading) return <PageSkeleton />;
  if (meta.error) return <ErrorNote message={meta.error} onRetry={meta.reload} />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-ink3">
          <span>Step {step + 1} of 3</span>
          <span>{["Pick the exam", "Your dates", "Quick diagnostic"][step]}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-surface2")} />
          ))}
        </div>
      </div>

      {error ? <div className="mb-4"><ErrorNote message={error} /></div> : null}

      {step === 0 ? (
        <Card className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold">Which exam are you writing?</h2>
            <p className="mt-1 text-sm text-ink2">
              This sets the papers, negative marking and syllabus weights. You can change it later without losing
              progress.
            </p>
          </div>

          <input
            className="input"
            placeholder="Search exam, e.g. UPSC, SSC CGL, NDA"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search exams"
          />
          <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
            {families.map((f) => (
              <button key={f} type="button" className={cn("chip shrink-0", family === f && "chip-active")} onClick={() => setFamily(f)}>
                {f}
              </button>
            ))}
          </div>

          <div className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filtered.map((e) => {
              const selected = e.id === examId;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => chooseExam(e)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-start justify-between gap-2 rounded-xl border p-3 text-left transition",
                    selected ? "border-brand bg-brand-soft" : "border-line bg-surface hover:bg-surface2",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{e.short}</span>
                    <span className="block truncate text-xs text-ink2">{e.name}</span>
                    <span className="mt-1 block text-[0.6875rem] font-semibold uppercase tracking-wide text-ink3">
                      {e.papers.length} paper{e.papers.length > 1 ? "s" : ""}
                    </span>
                  </span>
                  {selected ? (
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-brand-ink">
                      <CheckIcon size={14} />
                    </span>
                  ) : null}
                </button>
              );
            })}
            {!filtered.length ? (
              <p className="col-span-full py-6 text-center text-sm text-ink2">
                No exam matches “{query}”. Clear the search, or pick the closest family and change it later.
              </p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <button type="button" className="btn-primary" disabled={!examId} onClick={() => setStep(1)}>
              Continue <ArrowRight size={17} />
            </button>
          </div>
        </Card>
      ) : null}

      {step === 1 && exam ? (
        <Card className="space-y-5">
          <div>
            <Pill tone="brand">{exam.short}</Pill>
            <h2 className="mt-2 font-display text-xl font-bold">When is the exam, and how much time do you have?</h2>
            <p className="mt-1 text-sm text-ink2">
              The planner counts backwards from this date. Choose a realistic daily figure — it tunes session length,
              not ambition.
            </p>
          </div>

          {exam.papers.length > 1 ? (
            <Field label="Paper / stage" htmlFor="paper">
              <select id="paper" className="input" value={paperId} onChange={(e) => setPaperId(e.target.value)}>
                {exam.papers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Exam date" hint="Use the official notification date if it is out." htmlFor="examDate">
              <input
                id="examDate"
                type="date"
                className="input"
                min={todayPlus(1)}
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </Field>
            <Field label="Study language" hint="The interface and generated notes use this language where supported." htmlFor="language">
              <select id="language" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                {(meta.data?.languages ?? []).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native} · {l.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <span className="label">Hours you can study on a normal day</span>
            <div className="flex flex-wrap gap-1.5">
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={cn("chip", dailyHours === h && "chip-active")}
                  aria-pressed={dailyHours === h}
                  onClick={() => setDailyHours(h)}
                >
                  {h}h
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-ink3">
              {dailyHours <= 2
                ? "A tight schedule. The plan will lean on short, high-yield blocks."
                : dailyHours >= 6
                  ? "A heavy schedule. The plan adds a revision block every third day."
                  : "A steady schedule. One long block and two short ones per day."}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface2 p-3">
            <div className="flex items-start gap-2 text-sm text-ink2">
              <CalendarIcon size={17} className="mt-0.5 shrink-0" />
              <p>
                About <b>{Math.round((new Date(examDate).getTime() - Date.now()) / 86400000)}</b> days from today ·{" "}
                <b>{dailyHours}h/day</b> · syllabus weights come from {exam.short}.
              </p>
            </div>
          </div>

          <div className="flex justify-between gap-2">
            <button type="button" className="btn-ghost" onClick={() => setStep(0)}>
              Back
            </button>
            <button type="button" className="btn-primary" disabled={!examDate} onClick={() => setStep(2)}>
              Continue <ArrowRight size={17} />
            </button>
          </div>
        </Card>
      ) : null}

      {step === 2 && exam ? (
        <Diagnostic
          exam={exam}
          examDate={examDate}
          dailyHours={dailyHours}
          language={language}
          paperId={paperId}
          onBack={() => setStep(1)}
          onComplete={async (grade) => {
            setBusy(true);
            setError("");
            try {
              await post("/api/onboarding", {
                action: "complete",
                examId: exam.id,
                paperId,
                examDate,
                dailyHours,
                language,
                diagnostic: grade
                  ? { accuracy: grade.accuracy, level: grade.level, weak: grade.weak, strong: grade.strong, bySubject: grade.bySubject }
                  : null,
              });
              invalidateMe();
              await fetchMe(true);
              router.replace("/home");
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Could not save your plan. Try again.");
              setBusy(false);
            }
          }}
          busy={busy}
        />
      ) : null}

      <p className="mt-4 text-center text-xs text-ink3">
        You can skip the diagnostic. The plan then starts at a beginner baseline and adapts after your first quiz.
      </p>
    </div>
  );
}

function Diagnostic({
  exam,
  examDate,
  dailyHours,
  language,
  paperId,
  onBack,
  onComplete,
  busy,
}: {
  exam: Exam;
  examDate: string;
  dailyHours: number;
  language: string;
  paperId: string;
  onBack: () => void;
  onComplete: (grade: Grade | null) => void;
  busy: boolean;
}) {
  const [stage, setStage] = useState<"intro" | "test" | "result">("intro");
  const [questions, setQuestions] = useState<DiagnosticQ[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const start = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await post<{ questions: DiagnosticQ[] }>("/api/onboarding", { action: "diagnostic", examId: exam.id });
      setQuestions(res.questions ?? []);
      setStage(res.questions?.length ? "test" : "intro");
      if (!res.questions?.length) setError("No diagnostic questions are available yet. Skip to build your plan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the diagnostic. Skip it and continue.");
    } finally {
      setLoading(false);
    }
  };

  const finish = async () => {
    if (!Object.keys(answers).length) {
      setError("Answer at least one question, or skip the diagnostic.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await post<Grade>("/api/onboarding", { action: "grade", examId: exam.id, answers });
      setGrade(res);
      setStage("result");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not grade the diagnostic.");
    } finally {
      setLoading(false);
    }
  };

  if (stage === "intro") {
    return (
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
            <TargetIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-xl font-bold">A 10-question starting point</h2>
            <p className="mt-1 text-sm text-ink2">
              No timer, no negative marking, no score shared with anyone. It finds the two or three subjects to put
              first in your plan.
            </p>
          </div>
        </div>
        <ul className="grid gap-2 text-sm text-ink2 sm:grid-cols-2">
          <li className="flex items-center gap-2"><ClockIcon size={16} /> About 6 minutes</li>
          <li className="flex items-center gap-2"><SparklesIcon size={16} /> Adapts the first week</li>
          <li className="flex items-center gap-2"><CheckIcon size={16} /> Can be skipped</li>
          <li className="flex items-center gap-2"><RefreshIcon size={16} /> Retake any time</li>
        </ul>
        {error ? <ErrorNote message={error} /> : null}
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className="btn-ghost" onClick={onBack}>
            Back
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline" disabled={busy} onClick={() => onComplete(null)}>
              Skip for now
            </button>
            <button type="button" className="btn-primary" disabled={loading} onClick={start}>
              {loading ? "Loading…" : "Start diagnostic"} <ArrowRight size={17} />
            </button>
          </div>
        </div>
        <p className="text-xs text-ink3">
          Target: {exam.short} · {examDate} · {dailyHours}h/day. You can change all of it in Profile.
        </p>
      </Card>
    );
  }

  if (stage === "test") {
    const q = questions[index];
    const answered = Object.keys(answers).length;
    return (
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Pill tone="neutral">
            Question {index + 1} / {questions.length}
          </Pill>
          <span className="text-xs font-semibold text-ink3">{answered} answered</span>
        </div>
        <Meter value={((index + 1) / questions.length) * 100} label={`Question ${index + 1}`} />

        <div>
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <Pill tone="brand">{q.subject}</Pill>
            <Pill tone="neutral">{q.topic}</Pill>
            <Pill tone="warn">{q.difficulty}</Pill>
          </div>
          <p className="text-[1.0625rem] font-semibold leading-7">{q.stem}</p>
        </div>

        <div className="space-y-2">
          {q.options.map((opt, i) => {
            const selected = answers[q.id] === String(i);
            return (
              <button
                key={i}
                type="button"
                className={cn("option", selected && "option-selected")}
                aria-pressed={selected}
                onClick={() => setAnswers((a) => ({ ...a, [q.id]: String(i) }))}
              >
                <span className="optkey">{String.fromCharCode(65 + i)}</span>
                <span className="text-sm leading-6">{opt}</span>
              </button>
            );
          })}
        </div>

        {error ? <ErrorNote message={error} /> : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn-ghost" onClick={() => (index === 0 ? setStage("intro") : setIndex(index - 1))}>
            {index === 0 ? "Cancel" : "Previous"}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                if (answers[q.id]) {
                  setAnswers((a) => {
                    const next = { ...a };
                    delete next[q.id];
                    return next;
                  });
                }
                if (index + 1 < questions.length) setIndex(index + 1);
                else void finish();
              }}
            >
              Skip
            </button>
            {index + 1 < questions.length ? (
              <button type="button" className="btn-primary" onClick={() => setIndex(index + 1)}>
                Next
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={loading} onClick={finish}>
                {loading ? "Checking…" : "See my level"}
              </button>
            )}
          </div>
        </div>
        <p className="text-center text-xs text-ink3">
          {exam.short} diagnostic. Topics are practice questions, not PYQs.
        </p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-good-soft text-good">
          <CheckIcon size={22} />
        </span>
        <div>
          <h2 className="font-display text-xl font-bold">
            {grade ? `${grade.accuracy}% · ${grade.level} start` : "Starting from a clean baseline"}
          </h2>
          <p className="mt-1 text-sm text-ink2">
            {grade
              ? `You got ${grade.correct} of ${grade.total} right. The first week puts ${grade.weak.length ? grade.weak.slice(0, 2).join(" and ") : "a mix of subjects"} first.`
              : "The plan will adapt after your first quiz, which is a better signal than a guess."}
          </p>
        </div>
      </div>

      {grade?.bySubject.length ? (
        <div className="space-y-2.5 rounded-xl border border-line bg-surface2 p-3.5">
          <p className="text-xs font-bold uppercase tracking-wide text-ink3">By subject</p>
          {grade.bySubject.map((s) => (
            <div key={s.subject}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{s.subject}</span>
                <span className={cn("shrink-0 font-bold tabular-nums", s.accuracy < 55 ? "text-bad" : s.accuracy >= 70 ? "text-good" : "text-warn")}>
                  {s.accuracy}%
                </span>
              </div>
              <Meter value={s.accuracy} tone={s.accuracy < 55 ? "bad" : s.accuracy >= 70 ? "good" : "warn"} />
            </div>
          ))}
        </div>
      ) : null}

      {error ? <ErrorNote message={error} /> : null}

      <div className="rounded-xl border border-brand/30 bg-brand-soft p-3.5 text-sm text-brand">
        <b>Next:</b> Paraspara Dīkṣā will create a day-by-day plan up to {examDate}, with revision every third day and a mock
        every week.
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn-ghost" onClick={() => setStage("intro")} disabled={busy}>
          Retake
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => onComplete(grade)}>
          {busy ? "Building your plan…" : "Build my plan"} <ArrowRight size={17} />
        </button>
      </div>
      <p className="text-center text-xs text-ink3">
        Exam: {exam.name} · {dailyHours}h/day · {language.toUpperCase()}
      </p>
    </Card>
  );
}
