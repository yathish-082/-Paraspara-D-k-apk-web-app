"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, Disclosure, EmptyState, ErrorNote, PageSkeleton, Pill, useFlash } from "@/components/ui";
import { ArrowRight, CheckIcon, FlagIcon, RefreshIcon, TargetIcon, WarningIcon, XIcon, CardsIcon } from "@/components/icons";
import { ReportQuestionSheet } from "@/components/report-sheet";
import { ApiError, patch, post, relative, useApi, cn } from "@/lib/client";

type MistakeRow = {
  id: string;
  questionId: string;
  attemptId: string | null;
  reason: string;
  note: string | null;
  resolved: boolean;
  createdAt: string;
  question: {
    id: string;
    stem: string;
    options: string[];
    answer: string | null;
    explanation: string | null;
    subject: string;
    topic: string;
    difficulty: string;
    type: string;
    isPyq: boolean;
    needsReview: boolean;
    sourceRef: string | null;
    sourceUrl: string | null;
  };
};

type Payload = { mistakes: MistakeRow[]; counts: Record<string, number>; total: number };

const REASONS: { id: string; label: string; hint: string; tone: "bad" | "warn" | "brand" | "neutral" }[] = [
  { id: "concept", label: "Concept gap", hint: "I did not know it", tone: "bad" },
  { id: "silly", label: "Silly slip", hint: "I knew it, rushed it", tone: "warn" },
  { id: "time", label: "Time pressure", hint: "Too slow, guessed", tone: "brand" },
  { id: "skipped", label: "Skipped", hint: "Left it blank", tone: "neutral" },
];

export default function MistakesPage() {
  return (
    <AppShell title="Mistake notebook">
      <Mistakes />
    </AppShell>
  );
}

function Mistakes() {
  const router = useRouter();
  const flash = useFlash();
  const [reason, setReason] = useState("all");
  const [showResolved, setShowResolved] = useState(false);
  const data = useApi<Payload>(`/api/mistakes?reason=${reason}&resolved=${showResolved}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportStem, setReportStem] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const counts = data.data?.counts ?? {};

  const retest = async (ids: string[]) => {
    setBusy("retest");
    try {
      const res = await post<{ quiz: { id: string } }>("/api/mistakes", { questionIds: ids });
      router.push(`/practice/quiz/${res.quiz.id}`);
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not build the retest.", "bad");
      setBusy(null);
    }
  };

  const update = async (id: string, body: Record<string, unknown>, success: string) => {
    setBusy(id);
    try {
      await patch("/api/mistakes", { id, ...body });
      flash.show(success);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not update that item.", "bad");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/practice" className="mb-1 inline-block text-xs font-bold text-brand">← Practice</Link>
          <h1 className="font-display text-2xl font-bold tracking-tight">Mistake notebook</h1>
          <p className="mt-0.5 text-sm text-ink2">
            A wrong answer is only useful after you name why. Sort them, fix the ones that matter, then retest.
          </p>
        </div>
        <button type="button" className="btn-sm btn-primary" disabled={busy === "retest" || !data.data?.total} onClick={() => retest([])}>
          {busy === "retest" ? "Building…" : "Retest 20"} <RefreshIcon size={15} />
        </button>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
        <button type="button" className={cn("chip shrink-0", reason === "all" && "chip-active")} onClick={() => setReason("all")}>
          All <span className="text-ink3">{Object.values(counts).reduce((s, n) => s + n, 0)}</span>
        </button>
        {REASONS.map((r) => (
          <button key={r.id} type="button" className={cn("chip shrink-0", reason === r.id && "chip-active")} onClick={() => setReason(r.id)}>
            {r.label} <span className="text-ink3">{counts[r.id] ?? 0}</span>
          </button>
        ))}
        <button type="button" className={cn("chip shrink-0", showResolved && "chip-active")} onClick={() => setShowResolved((v) => !v)}>
          {showResolved ? "Showing resolved" : "Show resolved"}
        </button>
      </div>

      {data.loading ? (
        <PageSkeleton />
      ) : data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : !data.data?.mistakes.length ? (
        <EmptyState
          icon={showResolved ? <CheckIcon size={24} /> : <TargetIcon size={24} />}
          title={showResolved ? "Nothing resolved yet" : reason === "all" ? "The notebook is empty" : "No mistakes in this group"}
          body={
            showResolved
              ? "Items you mark fixed appear here. Nothing is deleted — that history is how weak topics are detected."
              : reason === "all"
                ? "Take a quiz and get a few wrong. A wrong answer is more useful than a lucky right one, because it tells the plan where to go."
                : "Try another group, or take a fresh quiz to fill this one."
          }
          action={{ label: "Take a quiz", href: "/practice/quiz" }}
          secondary={reason !== "all" ? { label: "Show all", href: "/practice/mistakes" } : { label: "Back to practice", href: "/practice" }}
        />
      ) : (
        <div className="space-y-3">
          {data.data.mistakes.map((m) => {
            const q = m.question;
            const correct = q.answer != null ? q.options[Number(q.answer)] : null;
            return (
              <Card key={m.id} className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone={(REASONS.find((r) => r.id === m.reason)?.tone ?? "neutral")}>
                    {REASONS.find((r) => r.id === m.reason)?.label ?? m.reason}
                  </Pill>
                  <Pill tone="neutral">{q.subject}</Pill>
                  {q.topic ? <Pill tone="neutral">{q.topic}</Pill> : null}
                  {q.isPyq ? <span className="badge-pyq">PYQ</span> : <span className="badge-practice">Practice</span>}
                  <span className="ml-auto text-[0.6875rem] text-ink3">{relative(m.createdAt)}</span>
                </div>

                <p className="text-sm font-semibold leading-6">{q.stem}</p>

                <div className="flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={busy === m.id}
                      className={cn("chip text-xs", m.reason === r.id && "chip-active")}
                      onClick={() => update(m.id, { reason: r.id }, "Reason updated.")}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <Disclosure title="Answer and explanation">
                  <div className="space-y-2">
                    {correct ? (
                      <p className="text-sm"><b className="text-good">Correct answer:</b> {correct}</p>
                    ) : (
                      <p className="text-sm text-warn">This question has no verified answer key yet. It is flagged for review.</p>
                    )}
                    {q.explanation ? <p className="whitespace-pre-line text-sm leading-6">{q.explanation}</p> : <p className="text-xs text-ink3">No explanation written yet.</p>}
                    {q.sourceRef ? <p className="text-[0.6875rem] font-semibold text-brand">{q.sourceRef}</p> : null}
                  </div>
                </Disclosure>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="input h-10 min-h-0 flex-1 text-sm"
                    placeholder="Add a one-line note: what exactly went wrong?"
                    defaultValue={notes[m.id] ?? m.note ?? ""}
                    onChange={(e) => setNotes((n) => ({ ...n, [m.id]: e.target.value }))}
                    aria-label="Note for this mistake"
                  />
                  <button
                    type="button"
                    className="btn-xs btn-outline"
                    disabled={busy === m.id}
                    onClick={() => update(m.id, { note: notes[m.id] ?? m.note ?? "" }, "Note saved.")}
                  >
                    Save note
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                  <button type="button" className="btn-xs btn-primary" onClick={() => retest([m.questionId])} disabled={busy === "retest"}>
                    Retest this
                  </button>
                  <button
                    type="button"
                    className="btn-xs btn-outline"
                    disabled={busy === m.id}
                    onClick={() => update(m.id, { resolved: !m.resolved }, m.resolved ? "Moved back to open." : "Marked fixed.")}
                  >
                    {m.resolved ? <><XIcon size={12} /> Reopen</> : <><CheckIcon size={12} /> Mark fixed</>}
                  </button>
                  <button
                    type="button"
                    className="btn-xs btn-ghost ml-auto"
                    onClick={() => { setReportId(q.id); setReportStem(q.stem); }}
                  >
                    <FlagIcon size={12} /> Report
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="rounded-xl bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <b className="text-ink2">Why this works:</b> labelling a mistake changes what you do next. A concept gap sends you
        back to the chapter; a silly slip sends you to a slower reading drill; time pressure sends you to timed sets.
        Marking items fixed never deletes them — the analytics still use that history.
      </p>

      <ReportQuestionSheet open={Boolean(reportId)} onClose={() => setReportId(null)} questionId={reportId} questionStem={reportStem} />
    </div>
  );
}
