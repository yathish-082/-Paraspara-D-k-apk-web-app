"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import { ArrowRight, BoltIcon, BookIcon, CalendarIcon, CheckIcon, RefreshIcon, SparklesIcon, TargetIcon } from "@/components/icons";
import { ApiError, fmtDate, post, useApi, cn } from "@/lib/client";

type CAQuestion = { stem: string; options: string[]; answer: number | string; explanation?: string };
type Item = {
  id: string;
  date: string;
  category: string;
  headline: string;
  summary: string;
  exam_relevance: string | null;
  questions: CAQuestion[];
};

type Payload = {
  items: Item[];
  categories: { category: string; n: number }[];
  total: number;
  quizzesTaken: number;
  note: string;
};

export default function CurrentAffairsPage() {
  return (
    <AppShell title="Current affairs">
      <CurrentAffairs />
    </AppShell>
  );
}

function CurrentAffairs() {
  const router = useRouter();
  const flash = useFlash();
  const [category, setCategory] = useState("all");
  const data = useApi<Payload>(`/api/current-affairs?category=${category}&days=30`, [category]);
  const [open, setOpen] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const startQuiz = async (item: Item) => {
    setBusy(item.id);
    flash.clear();
    try {
      const res = await post<{ quiz: { id: string } }>("/api/current-affairs", { itemId: item.id });
      router.push(`/practice/quiz/${res.quiz.id}`);
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not build the check. Try again.", "bad");
      setBusy(null);
    }
  };

  const items = data.data?.items ?? [];
  const dates = [...new Set(items.map((i) => i.date))];
  const questionCount = items.reduce((n, i) => n + i.questions.length, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Current affairs</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Short, exam-relevant briefs with a two-question check each. Read, answer, lock it in before it fades.
          </p>
        </div>
        <Link href="/practice/quiz" className="btn-sm btn-outline"><SparklesIcon size={15} /> Full quiz</Link>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Briefs" value={data.data?.total ?? "—"} hint="last 30 days" icon={<BookIcon size={16} />} />
        <Stat label="Active days" value={dates.length} hint="with a capsule" icon={<CalendarIcon size={16} />} />
        <Stat label="Quick checks" value={questionCount} hint="2 per brief" icon={<TargetIcon size={16} />} tone="brand" />
        <Stat label="Checks taken" value={data.data?.quizzesTaken ?? 0} hint="all time" icon={<CheckIcon size={16} />} tone="good" />
      </div>

      <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
        <button type="button" className={cn("chip shrink-0", category === "all" && "chip-active")} onClick={() => setCategory("all")}>
          All
        </button>
        {(data.data?.categories ?? []).map((c) => (
          <button key={c.category} type="button" className={cn("chip shrink-0", category === c.category && "chip-active")} onClick={() => setCategory(c.category)} aria-pressed={category === c.category}>
            {c.category} <span className="text-ink3">{c.n}</span>
          </button>
        ))}
      </div>

      {data.loading ? (
        <PageSkeleton />
      ) : data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : !items.length ? (
        <EmptyState
          icon={<BoltIcon size={24} />}
          title={category === "all" ? "No current-affairs briefs yet" : `Nothing in ${category}`}
          body={
            category === "all"
              ? "Briefs appear here as they are published. Meanwhile, keep your daily quiz habit going with a short mixed set."
              : "Try another category, or read everything from the last 30 days."
          }
          action={category === "all" ? { label: "Take a mixed quiz", href: "/practice/quiz" } : { label: "Show all briefs", onClick: () => setCategory("all") }}
          secondary={{ label: "Back home", href: "/home" }}
        />
      ) : (
        <>
          <p className="text-xs text-ink3">{data.data?.note}</p>
          <div className="space-y-2.5">
            {items.map((item) => {
              const isOpen = open === item.id;
              return (
                <Card key={item.id} className={cn("space-y-2.5", isOpen && "border-brand/40")}>
                  <button type="button" className="w-full text-left" onClick={() => setOpen(isOpen ? null : item.id)} aria-expanded={isOpen}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="brand">{item.category}</Pill>
                      <span className="text-[0.6875rem] font-semibold text-ink3">{fmtDate(item.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                      {item.questions.length ? <Pill tone="neutral">{item.questions.length} Q check</Pill> : null}
                      <span className="ml-auto text-xs font-semibold text-brand">{isOpen ? "Hide" : "Read"}</span>
                    </div>
                    <h2 className="mt-1.5 font-display text-[1.0625rem] font-bold leading-6">{item.headline}</h2>
                  </button>

                  <p className={cn("text-sm leading-6 text-ink2", !isOpen && "line-clamp-2")}>{item.summary}</p>

                  {isOpen ? (
                    <>
                      {item.exam_relevance ? (
                        <div className="rounded-xl border border-brand/25 bg-brand-soft/60 px-3 py-2.5">
                          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-brand">Why it matters for the exam</p>
                          <p className="mt-0.5 text-sm leading-6 text-ink">{item.exam_relevance}</p>
                        </div>
                      ) : null}

                      {item.questions.length ? (
                        <div className="space-y-2 rounded-xl border border-line bg-surface2/60 p-3">
                          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink3">Quick check</p>
                          {item.questions.map((q, qi) => {
                            const correct = Number(q.answer);
                            const revealedThis = revealed[`${item.id}:${qi}`] != null;
                            const pick = revealed[`${item.id}:${qi}`];
                            return (
                              <div key={qi} className="space-y-1.5">
                                <p className="text-sm font-semibold leading-6">{qi + 1}. {q.stem}</p>
                                <div className="grid gap-1.5">
                                  {q.options.map((opt, oi) => {
                                    const isPick = pick === oi;
                                    const isRight = revealedThis && oi === correct;
                                    const isWrong = revealedThis && isPick && oi !== correct;
                                    return (
                                      <button
                                        key={oi}
                                        type="button"
                                        disabled={revealedThis}
                                        onClick={() => setRevealed((r) => ({ ...r, [`${item.id}:${qi}`]: oi }))}
                                        className={cn(
                                          "flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition",
                                          isRight ? "border-good/60 bg-good-soft" : isWrong ? "border-bad/60 bg-bad-soft" : "border-line bg-surface hover:border-brand/50",
                                          revealedThis && !isRight && !isWrong && "opacity-65",
                                        )}
                                      >
                                        <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.625rem] font-bold", isRight ? "bg-good text-white" : isWrong ? "bg-bad text-white" : "bg-surface2 text-ink2")}>
                                          {String.fromCharCode(65 + oi)}
                                        </span>
                                        <span className="flex-1 leading-5">{opt}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                {revealedThis ? (
                                  <p className={cn("rounded-lg px-2.5 py-2 text-xs leading-5", pick === correct ? "bg-good-soft text-good" : "bg-bad-soft text-bad")}>
                                    <b>{pick === correct ? "Correct." : `Not quite — the answer is ${String.fromCharCode(65 + correct)}.`}</b>{" "}
                                    <span className="text-ink2">{q.explanation ?? ""}</span>
                                  </p>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                        {item.questions.length ? (
                          <button type="button" className="btn-sm btn-primary" disabled={busy === item.id} onClick={() => startQuiz(item)}>
                            {busy === item.id ? "Building…" : `Test me on this (${item.questions.length} Q)`} <ArrowRight size={15} />
                          </button>
                        ) : (
                          <span className="text-xs text-ink3">No check attached to this brief yet.</span>
                        )}
                        <Link href={`/practice/quiz?topic=${encodeURIComponent(item.category)}`} className="btn-sm btn-outline">Practise {item.category}</Link>
                      </div>
                    </>
                  ) : null}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <p className="flex items-start gap-2">
          <RefreshIcon size={14} className="mt-0.5 shrink-0" />
          Briefs are short by design. The quick check turns reading into recall; a brief you only read is forgotten within a
          day, one you tested stays for weeks.
        </p>
      </div>
    </div>
  );
}
