"use client";

import { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, ErrorNote, Field, Pill, useFlash } from "@/components/ui";
import { ArrowRight, CheckIcon, MessageIcon, SparklesIcon, WarningIcon } from "@/components/icons";
import { ApiError, post, put, useApi, cn } from "@/lib/client";

type Materials = { materials: { id: string; title: string; status: string }[] };
type Result = {
  id: string;
  question: string;
  steps: { label: string; body: string }[];
  sources: { page: number; heading: string; quote: string }[];
  topic: string;
  mode: "grounded" | "method" | "no-match";
  disclaimer: string;
  engines: { retrieval: string; method: string; llm: string };
  suggest: { label: string; href: string }[];
};

const EXAMPLES = [
  "A train 180 m long crosses a platform in 30 s at 54 km/h. Find the platform length.",
  "Explain the difference between Article 32 and Article 226.",
  "What did the chapter say about the monetary policy committee?",
  "A shopkeeper marks up by 40% and gives 25% discount. What is the profit?",
];

export default function DoubtPage() {
  return (
    <AppShell title="Doubt solver">
      <Doubt />
    </AppShell>
  );
}

function Doubt() {
  const materials = useApi<Materials>("/api/materials");
  const flash = useFlash();
  const [question, setQuestion] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const ask = async () => {
    if (question.trim().length < 4) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const res = await post<Result>("/api/ask", { question: question.trim(), materialId: materialId || null });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not work through that doubt. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const saveCard = async () => {
    if (!result) return;
    try {
      await put("/api/ask", {
        front: result.question,
        back: result.steps.map((s) => `${s.label}: ${s.body}`).join("\n\n"),
        materialId: materialId || null,
        sourceRef: result.sources[0] ? `Page ${result.sources[0].page}` : null,
      });
      setSaved(true);
      flash.show("Saved as a flashcard. It is due today.");
    } catch {
      flash.show("Could not save the card.", "bad");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href="/practice" className="mb-1 inline-block text-xs font-bold text-brand">← Practice</Link>
        <h1 className="font-display text-2xl font-bold tracking-tight">Doubt solver</h1>
        <p className="mt-0.5 text-sm text-ink2">
          Stuck on one step? Paste the doubt. The solver shows the method and cites your own pages — it does not invent a fact.
        </p>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <Card className="space-y-3">
        <Field label="What are you stuck on?" hint="Include the numbers and the unit you need. A screenshot cannot be read yet — paste the text." htmlFor="doubt">
          <textarea
            id="doubt"
            className="input min-h-[110px] resize-y"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. A train 180 m long crosses a platform in 30 s at 54 km/h. Find the platform length."
          />
        </Field>
        <Field label="Ground it in a material (optional)" hint="If selected, the answer quotes your own uploaded pages first." htmlFor="doubt-material">
          <select id="doubt-material" className="input" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
            <option value="">No material — method only</option>
            {(materials.data?.materials ?? []).map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((e) => (
            <button key={e} type="button" className="chip text-left text-xs" onClick={() => setQuestion(e)}>
              {e.length > 52 ? e.slice(0, 52) + "…" : e}
            </button>
          ))}
        </div>
        {error ? <ErrorNote message={error} /> : null}
        <button type="button" className="btn-primary w-full" disabled={busy || question.trim().length < 4} onClick={ask}>
          {busy ? "Working through it…" : "Solve this doubt"} <ArrowRight size={16} />
        </button>
      </Card>

      {result ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={result.mode === "grounded" ? "good" : result.mode === "method" ? "warn" : "neutral"}>
              {result.mode === "grounded" ? "From your material" : result.mode === "method" ? "Method only" : "Not enough context"}
            </Pill>
            <Pill tone="neutral">{result.topic}</Pill>
            <button type="button" className="btn-xs btn-outline ml-auto" onClick={saveCard} disabled={saved}>
              {saved ? <><CheckIcon size={12} /> Saved</> : "Save as flashcard"}
            </button>
          </div>

          <div className="space-y-2.5">
            {result.steps.map((s, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-brand">{s.label}</p>
                <p className="mt-1 text-sm leading-6">{s.body}</p>
              </div>
            ))}
          </div>

          {result.sources.length ? (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink3">Quoted from your material</p>
              <div className="space-y-1.5">
                {result.sources.map((s, i) => (
                  <div key={i} className="rounded-lg bg-surface2 p-2.5">
                    <p className="text-[0.6875rem] font-bold text-brand">Page {s.page} · {s.heading}</p>
                    <p className="mt-0.5 text-xs italic leading-5 text-ink2">“{s.quote}”</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <p className="flex items-start gap-2 rounded-xl bg-warn-soft p-3 text-xs leading-5 text-warn">
            <WarningIcon size={15} className="mt-0.5 shrink-0" /> {result.disclaimer}
          </p>

          <div className="border-t border-line pt-3">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink3">What to do next</p>
            <div className="flex flex-wrap gap-1.5">
              {result.suggest.map((s) => (
                <Link key={s.href + s.label} href={s.href} className="btn-xs btn-outline">{s.label}</Link>
              ))}
            </div>
          </div>

          <p className="text-[0.6875rem] text-ink3">
            <MessageIcon size={11} className="mr-1 inline" />
            Engines: {result.engines.retrieval} · {result.engines.method} · LLM {result.engines.llm}.
          </p>
        </Card>
      ) : (
        <div className="rounded-2xl border border-line bg-surface2 p-4">
          <p className="flex items-start gap-2 text-xs leading-5 text-ink3">
            <SparklesIcon size={15} className="mt-0.5 shrink-0" />
            The solver is honest by design: if your material does not contain the answer, it says so and shows the closest pages.
            That is more useful than a confident wrong explanation.
          </p>
        </div>
      )}
    </div>
  );
}
