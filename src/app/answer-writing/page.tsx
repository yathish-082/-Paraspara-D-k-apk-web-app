"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Field, Meter, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BoltIcon, BookIcon, ChartIcon, CheckIcon, ClockIcon, EditIcon, FlameIcon, RefreshIcon,
  SparklesIcon, TargetIcon, WarningIcon,
} from "@/components/icons";
import { ApiError, fmtDate, fmtDateTime, post, useApi, cn } from "@/lib/client";

type Prompt = {
  id: string;
  subject: string;
  topic: string;
  directive: string;
  limitWords: number;
  marks: number;
  prompt: string;
  keywords: string[];
};

type Criterion = { key: string; label: string; score: number; max: number; note: string };

type Feedback = {
  overall: number;
  max: number;
  wordCount: number;
  criteria: Criterion[];
  strengths: string[];
  fixes: string[];
  missingKeywords: string[];
};

type HistoryRow = {
  id: string;
  prompt: string;
  directive: string;
  limit_words: number;
  word_count: number;
  overall: number;
  created_at: string;
};

type Payload = {
  prompts: Prompt[];
  history: HistoryRow[];
  averageScore: number | null;
  note: string;
  rubric: string[];
};

type Result = {
  id: string;
  prompt: { id: string; text: string; subject: string; topic: string; directive: string; limitWords: number; marks: number };
  feedback: Feedback;
  disclaimer: string;
  next: { label: string; kind: string }[];
};

const DIRECTIVE_HINT: Record<string, string> = {
  discuss: "Present both sides with examples, then a balanced view.",
  "critically examine": "Take a position, weigh limitations, and end with a judgement.",
  examine: "Break into causes, factors and consequences with evidence.",
  analyse: "Look for patterns, factors and the relationships between them.",
  evaluate: "Judge merits and demerits against outcomes, then give a verdict.",
};

const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).filter(Boolean).length : 0);

export default function AnswerWritingPage() {
  return (
    <AppShell title="Answer writing">
      <AnswerWriting />
    </AppShell>
  );
}

function AnswerWriting() {
  const data = useApi<Payload>("/api/answer-writing");
  const flash = useFlash();
  const [promptId, setPromptId] = useState<string>("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const prompts = data.data?.prompts ?? [];
  const selected = useMemo(() => prompts.find((p) => p.id === promptId) ?? prompts[0] ?? null, [prompts, promptId]);
  const words = wordCount(text);

  useEffect(() => {
    if (selected && !promptId) setPromptId(selected.id);
  }, [selected, promptId]);

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;

  const d = data.data!;
  const limit = selected?.limitWords ?? 150;
  const ratio = limit ? words / limit : 0;
  const progressTone = ratio >= 0.9 && ratio <= 1.1 ? "good" : ratio > 1.1 ? "bad" : "warn";

  const submit = async () => {
    if (!selected) return;
    setError("");
    if (words < 25) {
      setError("Write at least 25 words — a two-line answer cannot be assessed properly.");
      return;
    }
    setBusy(true);
    try {
      const res = await post<Result>("/api/answer-writing", { promptId: selected.id, text });
      setResult(res);
      flash.show(`Evaluated: ${res.feedback.overall}/10 on the rubric. Read the fixes, then write it again.`);
      data.reload();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not evaluate that answer. Your draft is still here — try again.");
    } finally {
      setBusy(false);
    }
  };

  const retry = () => {
    if (!result) return;
    const fixes = result.feedback.fixes;
    setText((prev) => `${prev.trim()}\n\n${fixes.map((f) => `[ ] ${f}`).join("\n")}`);
    setResult(null);
    flash.show("Fixes added as a checklist at the bottom of your draft. Tick them as you rewrite.", "info");
  };

  const nextPrompt = () => {
    const idx = prompts.findIndex((p) => p.id === selected?.id);
    const next = prompts[(idx + 1) % prompts.length];
    if (next) {
      setPromptId(next.id);
      setResult(null);
      setText("");
      setError("");
      flash.show("New prompt loaded. Blank page, fresh attempt.", "info");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Answer writing</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Mains-style prompts with a transparent rubric. Write, get specific fixes, rewrite. A mentor stays the final judge.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link href="/planner" className="btn-sm btn-outline"><ClockIcon size={15} /> Planner</Link>
          <button type="button" className="btn-sm btn-primary" onClick={() => { setResult(null); setText(""); setError(""); }}>
            <EditIcon size={15} /> Blank draft
          </button>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Prompts" value={prompts.length} hint="authored practice" icon={<BookIcon size={16} />} />
        <Stat label="Answers written" value={d.history.length} hint="saved to your account" icon={<EditIcon size={16} />} tone="brand" />
        <Stat
          label="Average score"
          value={d.averageScore != null ? `${d.averageScore}/10` : "—"}
          hint={d.averageScore != null ? "across all drafts" : "write your first answer"}
          icon={<ChartIcon size={16} />}
          tone={d.averageScore != null && d.averageScore >= 6.5 ? "good" : "default"}
        />
        <Stat label="Best draft" value={d.history.length ? `${Math.max(...d.history.map((h) => Number(h.overall)))}/10` : "—"} hint="rubric score" icon={<FlameIcon size={16} />} tone="warn" />
      </div>

      {result ? (
        <ResultPanel result={result} onRetry={retry} onNextPrompt={nextPrompt} />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">1. Choose a prompt</h2>
              <span className="text-xs text-ink3">{prompts.length} prompts · all authored practice</span>
            </div>
            {!prompts.length ? (
              <p className="text-sm text-ink2">No prompts available right now.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {prompts.map((p) => {
                  const active = selected?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setPromptId(p.id); setResult(null); setError(""); }}
                      className={cn(
                        "rounded-xl border p-3 text-left transition",
                        active ? "border-brand bg-brand-soft ring-1 ring-brand/25" : "border-line hover:bg-surface2",
                      )}
                      aria-pressed={active}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Pill tone={active ? "brand" : "neutral"}>{p.subject}</Pill>
                        <span className="text-[0.625rem] font-bold uppercase tracking-wide text-accent-ink">{p.directive}</span>
                        <span className="ml-auto text-[0.625rem] font-semibold text-ink3">{p.marks} marks · {p.limitWords} words</span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold leading-5">{p.prompt}</p>
                      <p className="mt-1 truncate text-[0.625rem] text-ink3">{p.topic}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {selected ? (
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold">2. Write your answer</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone="neutral">{selected.marks} marks</Pill>
                  <Pill tone="neutral">{selected.limitWords} words</Pill>
                  <Pill tone="accent">Directive: {selected.directive}</Pill>
                </div>
              </div>

              <div className="rounded-xl border border-brand/25 bg-brand-soft/50 px-3 py-2.5">
                <p className="text-sm font-semibold leading-6">{selected.prompt}</p>
                <p className="mt-1 text-[0.6875rem] leading-5 text-ink2">
                  <b className="text-brand">What “{selected.directive}” asks:</b> {DIRECTIVE_HINT[selected.directive] ?? "Answer the directive explicitly and support it with examples."}
                </p>
              </div>

              {error ? <ErrorNote message={error} /> : null}

              <Field
                label="Your answer"
                hint="Write in paragraphs separated by a blank line, or use “- ” lines for measures. No need to be perfect — the fixes are the point."
                htmlFor="aw-text"
              >
                <textarea
                  id="aw-text"
                  className="input min-h-[300px] resize-y text-[0.9375rem] leading-7"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Start with a definition or context line, develop the body with two concrete examples, and close with a way forward…"
                  spellCheck
                />
              </Field>

              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={cn("font-bold tabular-nums", ratio > 1.1 ? "text-bad" : ratio >= 0.9 ? "text-good" : "text-warn")}>
                    {words} / {selected.limitWords} words
                  </span>
                  <span className="text-ink3">
                    {words < 25
                      ? `Write ${25 - words} more word${25 - words === 1 ? "" : "s"} to submit`
                      : ratio > 1.1
                        ? `${words - selected.limitWords} words over — trim adjectives`
                        : ratio < 0.9
                          ? `${selected.limitWords - words} words short — add an example and a data point`
                          : "Within the word limit"}
                  </span>
                </div>
                <Meter value={Math.min(100, ratio * 100)} tone={progressTone} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  className="btn-ghost btn-sm text-bad"
                  onClick={() => setText("")}
                  disabled={!text || busy}
                >
                  Clear draft
                </button>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-outline btn-sm" onClick={() => setPromptId(prompts[(prompts.findIndex((p) => p.id === selected.id) + 1) % prompts.length]?.id ?? selected.id)} disabled={busy || prompts.length < 2}>
                    Skip prompt
                  </button>
                  <button type="button" className="btn-primary" onClick={submit} disabled={busy || words < 25}>
                    <SparklesIcon size={16} /> {busy ? "Evaluating…" : "Evaluate my answer"}
                  </button>
                </div>
              </div>
              <p className="text-[0.6875rem] leading-5 text-ink3">
                Evaluation is rubric-based and runs on this device's study engine. It checks length, structure, directive language and
                content coverage — it does not fact-check every claim.
              </p>
            </Card>
          ) : null}
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold"><TargetIcon size={16} /> How you are scored</h2>
            <p className="mb-2 text-xs text-ink3">Five criteria, 10 points each. The overall is out of 10.</p>
            <ul className="space-y-1.5">
              {[
                ["Length", "Within ±10% of the asked word limit."],
                ["Structure", "Intro, 2–3 body blocks, closing synthesis and linking phrases."],
                ["Directive", "The answer does what the directive word asks."],
                ["Content coverage", "Uses the key ideas the prompt expects."],
                ["Clarity", "15–20 word sentences; bullets for measures."],
              ].map(([k, v]) => (
                <li key={k} className="rounded-lg bg-surface2 px-2.5 py-2">
                  <p className="text-xs font-bold">{k}</p>
                  <p className="text-[0.6875rem] leading-5 text-ink3">{v}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
              <WarningIcon size={12} className="mr-1 inline" /> {d.note}
            </p>
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Your drafts</h2>
              {d.history.length ? <Pill tone="neutral">{d.history.length}</Pill> : null}
            </div>
            {!d.history.length ? (
              <div className="rounded-xl border border-dashed border-line p-3 text-center">
                <p className="text-sm font-semibold">No drafts yet</p>
                <p className="mt-0.5 text-xs text-ink3">Pick a prompt and write 150 words. The first one is the hardest; the rubric makes the next one easier.</p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  {(showHistory ? d.history : d.history.slice(0, 5)).map((h) => (
                    <div key={h.id} className="rounded-lg border border-line px-2.5 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-xs font-semibold">{h.prompt}</p>
                        <span className={cn("shrink-0 text-xs font-bold tabular-nums", Number(h.overall) >= 7 ? "text-good" : Number(h.overall) >= 5.5 ? "text-warn" : "text-bad")}>
                          {h.overall}/10
                        </span>
                      </div>
                      <p className="mt-0.5 text-[0.625rem] text-ink3">
                        {h.word_count} words · {h.directive} · {fmtDateTime(h.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
                {d.history.length > 5 ? (
                  <button type="button" className="btn-ghost btn-xs mt-2 w-full" onClick={() => setShowHistory((v) => !v)}>
                    {showHistory ? "Show fewer" : `Show all ${d.history.length}`}
                  </button>
                ) : null}
                <p className="mt-2 text-[0.625rem] text-ink3">
                  Latest draft {fmtDate(d.history[0].created_at, { day: "numeric", month: "short" })}. Score trend improves when you rewrite from the fixes.
                </p>
              </>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Write better answers</h2>
            <ol className="space-y-2 text-sm text-ink2">
              {[
                "Decode the directive first — “critically examine” needs a verdict, not a list.",
                "One idea per paragraph; underline-worthy opening line in each.",
                "Two specifics beat five generalities: a scheme, a case, a number.",
                "Close with a way forward, not a summary of what you already said.",
              ].map((t, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.625rem] font-bold text-brand">{i + 1}</span>
                  <span className="leading-6">{t}</span>
                </li>
              ))}
            </ol>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Link href="/practice/quiz" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <BoltIcon size={16} className="shrink-0 text-brand" /> Take a quiz
            </Link>
            <Link href="/current-affairs" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <BookIcon size={16} className="shrink-0 text-brand" /> Current affairs
            </Link>
            <Link href="/progress" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <ChartIcon size={16} className="shrink-0 text-brand" /> Progress
            </Link>
            <Link href="/community" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <TargetIcon size={16} className="shrink-0 text-brand" /> Study rooms
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <p className="flex items-start gap-2">
          <RefreshIcon size={14} className="mt-0.5 shrink-0" />
          Prompts here are authored practice questions that mirror real directive words. They are never labelled as previous-year questions.
        </p>
      </div>
    </div>
  );
}

function ResultPanel({ result, onRetry, onNextPrompt }: { result: Result; onRetry: () => void; onNextPrompt: () => void }) {
  const f = result.feedback;
  const verdict = f.overall >= 7.5 ? "Strong draft" : f.overall >= 6 ? "Solid, close to exam-ready" : f.overall >= 4.5 ? "Right shape, thin on substance" : "Needs a rewrite from the fixes";

  return (
    <Card className="border-brand/40 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-brand">Rubric feedback</p>
          <h2 className="mt-0.5 font-display text-lg font-bold leading-6">{verdict}</h2>
          <p className="mt-0.5 text-xs text-ink3">{result.prompt.subject} · {result.prompt.directive} · {f.wordCount}/{result.prompt.limitWords} words</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-2xl bg-brand-soft px-4 py-2 text-center">
            <div className="font-display text-2xl font-bold leading-none text-brand">{f.overall}</div>
            <div className="mt-0.5 text-[0.625rem] font-semibold text-ink3">out of {f.max}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {f.criteria.map((c) => {
          const pct = (c.score / c.max) * 100;
          return (
            <div key={c.key} className="rounded-xl border border-line p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-semibold">{c.label}</p>
                <span className={cn("shrink-0 text-xs font-bold tabular-nums", pct >= 70 ? "text-good" : pct >= 50 ? "text-warn" : "text-bad")}>
                  {c.score}/{c.max}
                </span>
              </div>
              <div className="mt-1.5"><Meter value={pct} tone={pct >= 70 ? "good" : pct >= 50 ? "warn" : "bad"} /></div>
              <p className="mt-1.5 text-[0.6875rem] leading-5 text-ink3">{c.note}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-bad/30 bg-bad-soft/50 p-3">
          <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-bad"><TargetIcon size={15} /> Fix these next</h3>
          <ul className="space-y-1.5">
            {f.fixes.length ? f.fixes.map((x, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-6 text-ink2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-bad" /> {x}
              </li>
            )) : (
              <li className="text-sm text-ink2">No structural fixes needed. Rewrite it tighter and try a harder prompt.</li>
            )}
          </ul>
        </div>
        <div className="rounded-xl border border-good/30 bg-good-soft/50 p-3">
          <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-good"><CheckIcon size={15} /> What worked</h3>
          <ul className="space-y-1.5">
            {f.strengths.map((x, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-6 text-ink2">
                <CheckIcon size={13} className="mt-1.5 shrink-0 text-good" /> {x}
              </li>
            ))}
          </ul>
          {f.missingKeywords.length ? (
            <div className="mt-2 border-t border-good/20 pt-2">
              <p className="text-[0.625rem] font-bold uppercase tracking-wide text-ink3">Ideas you did not mention</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {f.missingKeywords.map((k) => <span key={k} className="rounded-md bg-surface px-1.5 py-0.5 text-[0.625rem] font-semibold text-ink2">{k}</span>)}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button type="button" className="btn-primary btn-sm" onClick={onRetry}>
          <RefreshIcon size={15} /> Rewrite with fixes
        </button>
        <button type="button" className="btn-outline btn-sm" onClick={onNextPrompt}>
          Next prompt <ArrowRight size={14} />
        </button>
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => {
            const lines = [
              `# Answer writing feedback`,
              "",
              `**Prompt:** ${result.prompt.text}`,
              `**Directive:** ${result.prompt.directive} · **Words:** ${f.wordCount}/${result.prompt.limitWords} · **Overall:** ${f.overall}/${f.max}`,
              "",
              "## Rubric",
              ...f.criteria.map((c) => `- **${c.label}: ${c.score}/${c.max}** — ${c.note}`),
              "",
              "## Fixes",
              ...f.fixes.map((x) => `- ${x}`),
              "",
              "## What worked",
              ...f.strengths.map((x) => `- ${x}`),
              "",
              "---",
              result.disclaimer,
            ];
            const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "studyai-answer-feedback.md";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export feedback
        </button>
        <p className="ml-auto text-[0.625rem] text-ink3">Draft saved · {fmtDate(new Date().toISOString())}</p>
      </div>
      <p className="rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
        <WarningIcon size={12} className="mr-1 inline" /> {result.disclaimer}
      </p>
    </Card>
  );
}
