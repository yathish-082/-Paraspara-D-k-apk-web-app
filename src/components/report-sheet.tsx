"use client";

import { useState } from "react";
import { ErrorNote, Field, Sheet } from "./ui";
import { CheckIcon } from "./icons";
import { ApiError, post, cn } from "@/lib/client";

export const REPORT_REASONS = [
  "Answer seems wrong",
  "Explanation is unclear",
  "Question is ambiguous",
  "Typo or formatting problem",
  "Source or year is wrong",
  "Other",
];

/** Report a wrong question. Every question in the app has an entry point to this. */
export function ReportQuestionSheet({
  open,
  onClose,
  questionId,
  questionStem,
}: {
  open: boolean;
  onClose: () => void;
  questionId: string | null;
  questionStem?: string;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const send = async () => {
    if (!questionId) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/reports", { questionId, reason, detail });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the report. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => {
        onClose();
        setDone(false);
        setDetail("");
      }}
      title={done ? "Report received" : "Report this question"}
      footer={
        done ? (
          <button type="button" className="btn-primary" onClick={() => { onClose(); setDone(false); setDetail(""); }}>
            Done
          </button>
        ) : (
          <>
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Send to review"}
            </button>
          </>
        )
      }
    >
      {done ? (
        <div className="py-3 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-good-soft text-good">
            <CheckIcon size={24} />
          </div>
          <p className="mt-3 text-sm text-ink2">
            Thank you. The question is now in the review queue and will not appear in new mocks until a human checks it.
            No further action is needed from you.
          </p>
        </div>
      ) : (
        <>
          {error ? <ErrorNote message={error} /> : null}
          {questionStem ? (
            <p className="line-clamp-3 rounded-lg bg-surface2 px-3 py-2 text-xs text-ink2">{questionStem}</p>
          ) : null}
          <Field label="What is wrong?">
            <div className="grid gap-1.5">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={cn("option py-2.5", reason === r && "option-selected")}
                  onClick={() => setReason(r)}
                  aria-pressed={reason === r}
                >
                  <span className={cn("mt-0.5 grid h-5 w-5 place-items-center rounded-full border", reason === r ? "border-brand bg-brand text-white" : "border-line")}>
                    {reason === r ? <CheckIcon size={12} /> : null}
                  </span>
                  <span className="text-sm">{r}</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="What should it say instead? (optional)" hint="A correction speeds up the fix. Do not paste a full answer key for a live test." htmlFor="rq-detail">
            <textarea id="rq-detail" className="input min-h-[80px]" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="The key should be option C because…" />
          </Field>
        </>
      )}
    </Sheet>
  );
}
