"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, ErrorNote, Field, PageSkeleton, Pill, useFlash } from "@/components/ui";
import { ArrowRight, BoltIcon, CardsIcon, CheckIcon, InfoIcon, SparklesIcon, TargetIcon, WarningIcon } from "@/components/icons";
import { ApiError, post, relative, useApi, cn } from "@/lib/client";

type Materials = { materials: { id: string; title: string; subject: string; status: string; cardCount: number }[] };
type Mocks = { topics: { subject: string; topic: string; n: number }[] };
type Quizzes = { quizzes: { id: string; title: string; mode: string; created_at: string; size: number; last_attempt: string | null }[] };

export default function QuizBuilderPage() {
  return (
    <AppShell title="Quiz generator">
      <Suspense fallback={<PageSkeleton />}>
        <Builder />
      </Suspense>
    </AppShell>
  );
}

const SUBJECTS = [
  "Polity & Governance",
  "History",
  "Geography",
  "Economy",
  "Environment & Ecology",
  "Science & Technology",
  "Quantitative Aptitude",
  "Reasoning",
  "English",
  "Current Affairs",
];

function Builder() {
  const params = useSearchParams();
  const router = useRouter();
  const flash = useFlash();
  const materials = useApi<Materials>("/api/materials");
  const mocks = useApi<Mocks>("/api/mocks");
  const recent = useApi<Quizzes>("/api/quizzes?limit=5");

  const [source, setSource] = useState<"bank" | "material">("bank");
  const [materialId, setMaterialId] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState(params.get("topic") ?? "");
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("mixed");
  const [mode, setMode] = useState<"practice" | "test">(params.get("mode") === "test" ? "test" : "practice");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (materials.data && !materialId && materials.data.materials.length) {
      const ready = materials.data.materials.find((m) => m.status === "ready");
      if (ready) setMaterialId(ready.id);
    }
  }, [materials.data, materialId]);

  const topics = useMemo(() => {
    const all = mocks.data?.topics ?? [];
    return subject ? all.filter((t) => t.subject === subject) : all;
  }, [mocks.data, subject]);
  const subjectOptions = useMemo(() => {
    const set = new Set([...(mocks.data?.topics ?? []).map((t) => t.subject), ...SUBJECTS]);
    return [...set].sort();
  }, [mocks.data]);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const payload: Record<string, unknown> = {
        source,
        count,
        difficulty,
        mode,
        timerMin: mode === "test" ? Math.max(5, Math.ceil(count * 1.2)) : 0,
      };
      if (source === "material") {
        if (!materialId) throw new ApiError("Choose a material with readable text first.", 400);
        payload.materialId = materialId;
      } else {
        if (subject) payload.subject = subject;
        if (topic) payload.topic = topic;
      }
      const res = await post<{ quiz: { id: string } }>("/api/quizzes", payload);
      router.push(`/practice/quiz/${res.quiz.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not build that quiz. Try fewer questions or another topic.");
      setBusy(false);
    }
  };

  const importable = materials.data?.materials.filter((m) => m.status === "ready") ?? [];

  return (
    <div className="space-y-4">
      <div>
        <Link href="/practice" className="mb-1 inline-block text-xs font-bold text-brand">← Practice</Link>
        <h1 className="font-display text-2xl font-bold tracking-tight">Build a quiz</h1>
        <p className="mt-0.5 text-sm text-ink2">
          Six question types, each one verified before it is shown. Generated questions are always labelled Practice.
        </p>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card className="space-y-4">
          <div>
            <span className="label">Where should the questions come from?</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSource("bank")}
                className={cn("rounded-xl border p-3 text-left transition", source === "bank" ? "border-brand bg-brand-soft" : "border-line hover:bg-surface2")}
                aria-pressed={source === "bank"}
              >
                <span className="flex items-center gap-2 text-sm font-bold"><TargetIcon size={16} /> Question bank</span>
                <span className="mt-0.5 block text-xs text-ink2">Verified practice questions across the syllabus. No AI quota used.</span>
              </button>
              <button
                type="button"
                onClick={() => setSource("material")}
                className={cn("rounded-xl border p-3 text-left transition", source === "material" ? "border-brand bg-brand-soft" : "border-line hover:bg-surface2")}
                aria-pressed={source === "material"}
              >
                <span className="flex items-center gap-2 text-sm font-bold"><SparklesIcon size={16} /> Your material</span>
                <span className="mt-0.5 block text-xs text-ink2">Built from one uploaded chapter. Uses one AI action.</span>
              </button>
            </div>
          </div>

          {source === "material" ? (
            <Field label="Material" hint={importable.length ? "Only materials with readable text can generate a quiz." : "No processed material yet — upload a chapter first."} htmlFor="material">
              {importable.length ? (
                <select id="material" className="input" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
                  {importable.map((m) => (
                    <option key={m.id} value={m.id}>{m.title} · {m.subject}</option>
                  ))}
                </select>
              ) : (
                <Link href="/library" className="btn-outline w-full">Upload a chapter <ArrowRight size={16} /></Link>
              )}
            </Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Subject" htmlFor="subject">
                <select id="subject" className="input" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(""); }}>
                  <option value="">Mixed subjects</option>
                  {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Topic" htmlFor="topic">
                <select id="topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
                  <option value="">Any topic</option>
                  {topics.map((t) => <option key={`${t.subject}-${t.topic}`} value={t.topic}>{t.topic} ({t.n})</option>)}
                  {topic && !topics.some((t) => t.topic === topic) ? <option value={topic}>{topic}</option> : null}
                </select>
              </Field>
            </div>
          )}

          <div>
            <span className="label">How many questions?</span>
            <div className="flex flex-wrap gap-1.5">
              {[5, 10, 15, 20, 25].map((n) => (
                <button key={n} type="button" className={cn("chip", count === n && "chip-active")} onClick={() => setCount(n)} aria-pressed={count === n}>{n}</button>
              ))}
            </div>
          </div>

          <div>
            <span className="label">Difficulty</span>
            <div className="flex flex-wrap gap-1.5">
              {["easy", "medium", "hard", "mixed"].map((d) => (
                <button key={d} type="button" className={cn("chip capitalize", difficulty === d && "chip-active")} onClick={() => setDifficulty(d)} aria-pressed={difficulty === d}>{d}</button>
              ))}
            </div>
          </div>

          <div>
            <span className="label">Mode</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" className={cn("rounded-xl border p-3 text-left", mode === "practice" ? "border-brand bg-brand-soft" : "border-line hover:bg-surface2")} onClick={() => setMode("practice")} aria-pressed={mode === "practice"}>
                <span className="text-sm font-bold">Practice</span>
                <span className="mt-0.5 block text-xs text-ink2">Check each answer and read the explanation as you go.</span>
              </button>
              <button type="button" className={cn("rounded-xl border p-3 text-left", mode === "test" ? "border-brand bg-brand-soft" : "border-line hover:bg-surface2")} onClick={() => setMode("test")} aria-pressed={mode === "test"}>
                <span className="text-sm font-bold">Timed test</span>
                <span className="mt-0.5 block text-xs text-ink2">Timer, no answers until you submit. {Math.ceil(count * 1.2)} min.</span>
              </button>
            </div>
          </div>

          {error ? <ErrorNote message={error} /> : null}

          <button type="button" className="btn-primary w-full" onClick={start} disabled={busy || (source === "material" && !materialId)}>
            {busy ? "Building your set…" : `Build ${count} questions`} <ArrowRight size={17} />
          </button>
          <p className="text-center text-xs text-ink3">
            {source === "material" ? "One AI action is used to generate and verify the set." : "Bank questions are free and do not use AI actions."}
          </p>
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-display text-base font-bold">What you get</h2>
            <ul className="space-y-2 text-sm text-ink2">
              {[
                "MCQ, true/false, fill-in, assertion–reason, match and short answer",
                "Each answer verified against the source before it is served",
                "Explanations with the page or chapter reference",
                "Report any question in one tap; it goes to a human queue",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2"><CheckIcon size={15} className="mt-0.5 shrink-0 text-good" /> {t}</li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Recent sets</h2>
            {recent.loading ? (
              <div className="space-y-2"><div className="skeleton h-10 w-full" /><div className="skeleton h-10 w-full" /></div>
            ) : !recent.data?.quizzes.length ? (
              <p className="text-sm text-ink2">Nothing yet. Your first set appears here so you can retake it or review the attempt.</p>
            ) : (
              <div className="space-y-1.5">
                {recent.data.quizzes.map((q) => (
                  <div key={q.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{q.title}</p>
                      <p className="text-[0.625rem] text-ink3">{q.size} Q · {relative(q.created_at)}</p>
                    </div>
                    <Link href={`/practice/quiz/${q.id}`} className="btn-xs btn-outline shrink-0">{q.last_attempt ? "Retake" : "Start"}</Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <InfoIcon size={14} className="mt-0.5 shrink-0" />
              No question is ever labelled PYQ unless it came from an official paper with a source URL. Bank and generated questions always say Practice.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
