"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, Disclosure, EmptyState, ErrorNote, Field, PageSkeleton, Pill, Sheet, Tabs, useFlash } from "@/components/ui";
import {
  ArrowRight, BookIcon, CardsIcon, CheckIcon, DownloadIcon, EditIcon, FlagIcon, MapIcon, NoteIcon,
  RefreshIcon, SparklesIcon, TargetIcon, TrashIcon, UploadIcon, WarningIcon, MessageIcon, SearchIcon,
} from "@/components/icons";
import { ApiError, del, fmtDate, patch, post, put, relative, useApi, cn } from "@/lib/client";

type Material = {
  id: string;
  title: string;
  kind: string;
  source_url: string | null;
  subject: string;
  topics: string[];
  folder: string;
  status: string;
  progress: number;
  page_count: number;
  word_count: number;
  generated: Generated;
  chunkCount: number;
  created_at: string;
};

type Generated = {
  summary?: {
    oneLine: string;
    fiveBullets: string[];
    onePage: string[];
    detailed: string[];
    readingMinutes: number;
    keywords: { phrase: string; count: number }[];
  };
  notes?: { sections: { title: string; bullets: string[] }[]; examPointers: string[]; traps: string[] };
  glossary?: { term: string; definition: string; page: number }[];
  mindmap?: { root: string; branches: { title: string; leaves: string[] }[] };
  mnemonic?: { phrase: string; hook: string; terms: string[] };
  formulas?: string[];
  generatedAt?: string;
  engine?: string;
};

type CardRow = { id: string; front: string; back: string; type: string; tags: string[]; due: string; reps: number; leech: number };
type QuizRow = { id: string; title: string; mode: string; created_at: string; timer_min: number };
type AttemptRow = { id: string; title: string; accuracy: number; score: number; max_score: number; submitted_at: string; correct: number; wrong: number; skipped: number };

type Detail = {
  material: Material;
  chunks: { id: string; idx: number; page: number; heading: string; text: string }[];
  cards: CardRow[];
  quizzes: QuizRow[];
  attempts: AttemptRow[];
};

type TabId = "summary" | "notes" | "mindmap" | "glossary" | "cards" | "ask" | "quizzes";

export default function MaterialPage() {
  return (
    <AppShell title="Material">
      <MaterialDetail />
    </AppShell>
  );
}

function MaterialDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const detail = useApi<Detail>(`/api/materials/${id}`);
  const flash = useFlash();
  const [tab, setTab] = useState<TabId>("summary");
  const [busy, setBusy] = useState<string | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  if (detail.loading) return <PageSkeleton />;
  if (detail.error) {
    return (
      <EmptyState
        icon={<BookIcon size={24} />}
        title="This material could not be opened"
        body={detail.error}
        action={{ label: "Back to library", href: "/library" }}
        secondary={{ label: "Try again", href: `/library/${id}` }}
      />
    );
  }
  const { material, cards, quizzes, attempts, chunks } = detail.data!;
  const generated = material.generated ?? {};
  const ready = Boolean(generated.summary);

  const action = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await fn();
      flash.show(success);
      detail.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "That did not work. Try again.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const process = () =>
    action("process", () => post(`/api/materials/${id}/process`, { cards: 16 }), "Study kit built: summary, notes, mind map and cards.");

  const regenerate = () =>
    action("regen", () => post(`/api/materials/${id}/regenerate`, { cards: 16 }), "Rebuilt with fresh output.");

  const moreCards = () =>
    action("cards", () => post(`/api/materials/${id}/cards`, { count: 12 }), "12 more cards added to your queue.");

  const remove = async () => {
    setBusy("delete");
    try {
      await del(`/api/materials/${id}`);
      router.replace("/library");
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not delete.", "bad");
      setBusy(null);
    }
  };

  const exportText = () => {
    const lines: string[] = [`# ${material.title}`, "", `${material.subject} · ${material.page_count} pages · ${material.word_count} words`, ""];
    if (generated.summary) {
      lines.push("## One-line summary", generated.summary.oneLine, "", "## Key points", ...generated.summary.fiveBullets.map((b) => `- ${b}`), "");
      lines.push("## One-page summary", ...generated.summary.onePage.map((p) => `${p}`), "");
    }
    if (generated.notes) {
      lines.push("## Revision notes");
      for (const s of generated.notes.sections) {
        lines.push(`### ${s.title}`, ...s.bullets.map((b) => `- ${b}`), "");
      }
      if (generated.notes.examPointers.length) lines.push("### Exam pointers", ...generated.notes.examPointers.map((p) => `- ${p}`), "");
      if (generated.notes.traps.length) lines.push("### Common traps", ...generated.notes.traps.map((p) => `- ${p}`), "");
    }
    if (generated.glossary?.length) lines.push("## Glossary", ...generated.glossary.map((g) => `- **${g.term}**: ${g.definition}`), "");
    lines.push("---", "Generated by Paraspara Dīkṣā from your uploaded text. Verify every line against the source page before revising from it.");
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${material.title.replace(/[^\w\- ]+/g, "").slice(0, 60) || "studyai-notes"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    flash.show("Markdown file downloaded.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/library" className="mb-1 inline-block text-xs font-bold text-brand">← Library</Link>
          <h1 className="font-display text-[1.4rem] font-bold leading-tight sm:text-2xl">{material.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink3">
            <Pill tone={ready ? "good" : material.status === "needs_transcript" ? "warn" : "brand"}>
              {ready ? "Ready" : material.status === "needs_transcript" ? "Needs text" : "Not processed"}
            </Pill>
            <span>{material.subject || "General"}</span>
            <span>· {material.page_count} pages</span>
            <span>· {material.word_count.toLocaleString("en-IN")} words</span>
            <span>· added {relative(material.created_at)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ready ? (
            <>
              <button type="button" className="btn-sm btn-outline" onClick={exportText}>
                <DownloadIcon size={15} /> Export
              </button>
              <button type="button" className="btn-sm btn-outline" onClick={() => window.print()}>
                Print
              </button>
            </>
          ) : null}
          <button type="button" className="btn-sm btn-ghost" onClick={() => setReportOpen(true)} aria-label="Report a problem with this material">
            <FlagIcon size={15} />
          </button>
          <button type="button" className="btn-sm btn-ghost text-bad" onClick={() => setDeleteOpen(true)} aria-label="Delete material">
            <TrashIcon size={15} />
          </button>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      {!ready ? (
        <SetupCard
          material={material}
          busy={busy}
          onProcess={process}
          onTranscript={async (text) => {
            await action("transcript", () => post(`/api/materials/${id}/transcript`, { text, cards: 16 }), "Transcript added and study kit built.");
          }}
          chunks={chunks}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs<TabId>
              value={tab}
              onChange={setTab}
              items={[
                { id: "summary", label: "Summary" },
                { id: "notes", label: "Notes" },
                { id: "mindmap", label: "Mind map" },
                { id: "glossary", label: "Glossary" },
                { id: "cards", label: `Cards (${cards.length})` },
                { id: "ask", label: "Ask" },
                { id: "quizzes", label: `Quizzes (${quizzes.length})` },
              ]}
            />
            <button type="button" className="btn-xs btn-outline" disabled={busy !== null} onClick={regenerate}>
              <RefreshIcon size={13} /> {busy === "regen" ? "Rebuilding…" : "Regenerate"}
            </button>
          </div>

          {tab === "summary" && generated.summary ? <SummaryTab material={material} summary={generated.summary} engine={generated.engine} generatedAt={generated.generatedAt} /> : null}
          {tab === "notes" && generated.notes ? <NotesTab notes={generated.notes} /> : null}
          {tab === "mindmap" && generated.mindmap ? <MindMapTab mindmap={generated.mindmap} mnemonic={generated.mnemonic} /> : null}
          {tab === "glossary" ? <GlossaryTab glossary={generated.glossary ?? []} /> : null}
          {tab === "cards" ? <CardsTab cards={cards} busy={busy} onMore={moreCards} materialId={id} /> : null}
          {tab === "ask" ? <AskTab materialId={id} title={material.title} /> : null}
          {tab === "quizzes" ? (
            <QuizzesTab
              material={material}
              quizzes={quizzes}
              attempts={attempts}
              onNew={() => setQuizOpen(true)}
            />
          ) : null}

          <p className="rounded-xl bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
            <b className="text-ink2">How this was made:</b> {generated.engine === "local-study-engine" ? "extractive local study engine" : generated.engine ?? "local study engine"} ·
            every line is taken from your own text, not invented. If a line looks wrong, open the source page and report it — it takes one tap.
            {generated.generatedAt ? ` Built ${relative(generated.generatedAt)}.` : ""}
          </p>
        </>
      )}

      <Sheet open={quizOpen} onClose={() => setQuizOpen(false)} title="Generate a quiz from this material">
        <QuizBuilder
          materialId={id}
          onStart={async (payload) => {
            setBusy("quiz");
            try {
              const res = await post<{ quiz: { id: string } }>("/api/quizzes", {
                source: "material",
                materialId: id,
                ...payload,
              });
              setQuizOpen(false);
              router.push(`/practice/quiz/${res.quiz.id}`);
            } catch (err) {
              flash.show(err instanceof ApiError ? err.message : "Could not build the quiz.", "bad");
            } finally {
              setBusy(null);
            }
          }}
          busy={busy === "quiz"}
        />
      </Sheet>

      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete this material?" footer={
        <>
          <button type="button" className="btn-ghost" onClick={() => setDeleteOpen(false)}>Keep it</button>
          <button type="button" className="btn-danger" onClick={remove} disabled={busy === "delete"}>
            {busy === "delete" ? "Deleting…" : "Delete permanently"}
          </button>
        </>
      }>
        <p className="text-sm text-ink2">
          This removes the file, its summary, its flashcards and its quizzes. Attempts already submitted stay in your
          progress history, because deleting evidence of practice would be dishonest.
        </p>
      </Sheet>

      <ReportSheet open={reportOpen} onClose={() => setReportOpen(false)} materialId={id} onDone={() => { setReportOpen(false); flash.show("Report sent to the review queue."); }} />
    </div>
  );
}

function SetupCard({
  material,
  busy,
  onProcess,
  onTranscript,
  chunks,
}: {
  material: Material;
  busy: string | null;
  onProcess: () => void;
  onTranscript: (text: string) => Promise<void>;
  chunks: { id: string }[];
}) {
  const [text, setText] = useState("");
  const needsText = material.status === "needs_transcript" || material.word_count < 40;
  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <SparklesIcon size={22} />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold">{needsText ? "This file has no readable text yet" : "Build the study kit"}</h2>
          <p className="mt-1 text-sm text-ink2">
            {needsText
              ? "Scanned PDFs, images and YouTube links often have no text layer. Paste the chapter or transcript below and Paraspara Dīkṣā will build the same summary, notes, mind map, glossary and cards."
              : "One pass creates a one-line summary, revision notes, a mind map, a glossary, mnemonics and 16 flashcards — all traceable to the source pages."}
          </p>
        </div>
      </div>

      {material.kind === "youtube" && material.source_url ? (
        <a href={material.source_url} target="_blank" rel="noreferrer" className="btn-sm btn-outline inline-flex">
          Open the video <ArrowRight size={14} />
        </a>
      ) : null}

      {needsText ? (
        <>
          <Field label="Paste the chapter or transcript" hint="At least a paragraph. Keep headings on their own line so notes get structure." htmlFor="transcript">
            <textarea
              id="transcript"
              className="input min-h-[170px] resize-y"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste the text here…"
            />
          </Field>
          <button
            type="button"
            className="btn-primary"
            disabled={busy !== null || text.trim().length < 80}
            onClick={() => onTranscript(text.trim())}
          >
            {busy === "transcript" ? "Building…" : "Build study kit from this text"} <ArrowRight size={16} />
          </button>
        </>
      ) : (
        <button type="button" className="btn-primary" disabled={busy !== null} onClick={onProcess}>
          {busy === "process" ? "Reading and building…" : "Build summary, notes and cards"} <ArrowRight size={16} />
        </button>
      )}

      {chunks.length ? <p className="text-xs text-ink3">{chunks.length} chunks indexed.</p> : null}
      <p className="rounded-xl bg-surface2 px-3 py-2.5 text-xs text-ink2">
        <WarningIcon size={14} className="mr-1 inline text-warn" />
        No invented facts: if the answer is not in your text, the app says so. Add the source chapter to fill a gap.
      </p>
    </Card>
  );
}

function SummaryTab({
  material,
  summary,
  engine,
  generatedAt,
}: {
  material: Material;
  summary: NonNullable<Generated["summary"]>;
  engine?: string;
  generatedAt?: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <Card>
          <p className="stat-label mb-1">In one line</p>
          <p className="prose-note font-semibold">{summary.oneLine}</p>
          <p className="mt-2 text-xs text-ink3">{summary.readingMinutes} min read · {engine === "local-study-engine" ? "extractive engine" : "local study engine"}</p>
        </Card>
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Five things that matter</h2>
          <ul className="space-y-2">
            {summary.fiveBullets.map((b, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-6">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.6875rem] font-bold text-brand">{i + 1}</span>
                {b}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">One-page summary</h2>
          <div className="prose-note space-y-2.5">
            {summary.onePage.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <div className="mt-3">
            <Disclosure title="Detailed summary (longer read)">
              <div className="space-y-2.5">
                {summary.detailed.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </Disclosure>
          </div>
        </Card>
      </div>
      <div className="space-y-4">
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Key terms</h2>
          <div className="flex flex-wrap gap-1.5">
            {summary.keywords.map((k) => (
              <span key={k.phrase} className="chip">
                {k.phrase} <span className="text-ink3">{k.count}</span>
              </span>
            ))}
            {!summary.keywords.length ? <p className="text-sm text-ink2">No strong terms detected. Try a longer chapter.</p> : null}
          </div>
        </Card>
        <Card>
          <h2 className="mb-1.5 font-display text-base font-bold">Source</h2>
          <p className="text-sm text-ink2">{material.page_count} pages · {material.word_count.toLocaleString("en-IN")} words</p>
          {material.source_url ? (
            <a href={material.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-block break-all text-xs font-semibold text-brand underline">
              {material.source_url}
            </a>
          ) : null}
          <p className="mt-2 text-xs text-ink3">Every sentence above is lifted from this document. Open the page and check before you revise from it.</p>
        </Card>
      </div>
    </div>
  );
}

function NotesTab({ notes }: { notes: NonNullable<Generated["notes"]> }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-3">
        {notes.sections.map((s, i) => (
          <Card key={i}>
            <h2 className="mb-2 font-display text-base font-bold">{s.title}</h2>
            <ul className="space-y-1.5">
              {s.bullets.map((b, j) => (
                <li key={j} className="flex gap-2 text-sm leading-6 text-ink2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  {b}
                </li>
              ))}
              {!s.bullets.length ? <li className="text-sm text-ink3">Not enough sentences in this section.</li> : null}
            </ul>
          </Card>
        ))}
        {!notes.sections.length ? <Card><p className="text-sm text-ink2">No chapter headings found. The summary tab still has the key points.</p></Card> : null}
      </div>
      <div className="space-y-3">
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Exam pointers</h2>
          <ul className="space-y-2">
            {notes.examPointers.map((p, i) => (
              <li key={i} className="flex gap-2 text-sm leading-6">
                <TargetIcon size={15} className="mt-1 shrink-0 text-good" /> {p}
              </li>
            ))}
            {!notes.examPointers.length ? <li className="text-sm text-ink3">No dates, Articles or numbers detected.</li> : null}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Common traps</h2>
          <ul className="space-y-2">
            {notes.traps.map((p, i) => (
              <li key={i} className="flex gap-2 text-sm leading-6">
                <WarningIcon size={15} className="mt-1 shrink-0 text-warn" /> {p}
              </li>
            ))}
            {!notes.traps.length ? <li className="text-sm text-ink3">No contrast or negation sentences detected.</li> : null}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function MindMapTab({ mindmap, mnemonic }: { mindmap: NonNullable<Generated["mindmap"]>; mnemonic?: Generated["mnemonic"] }) {
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-3 font-display text-base font-bold">Mind map</h2>
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-2xl bg-brand px-4 py-2.5 text-center font-display text-sm font-bold text-brand-ink">{mindmap.root}</div>
          <div className="h-4 w-px bg-line" aria-hidden="true" />
          <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {mindmap.branches.map((b, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface p-3">
                <p className="text-sm font-bold text-brand">{b.title}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {b.leaves.map((leaf, j) => (
                    <span key={j} className="chip text-[0.75rem]">{leaf}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
      {mnemonic ? (
        <Card>
          <h2 className="mb-1 font-display text-base font-bold">Mnemonic</h2>
          <p className="font-display text-2xl font-bold tracking-widest text-brand">{mnemonic.phrase}</p>
          <p className="mt-1 text-sm text-ink2">{mnemonic.terms.join(" · ")}</p>
          <p className="mt-2 rounded-xl bg-surface2 px-3 py-2 text-xs text-ink2">{mnemonic.hook}</p>
        </Card>
      ) : null}
    </div>
  );
}

function GlossaryTab({ glossary }: { glossary: NonNullable<Generated["glossary"]> }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () => glossary.filter((g) => `${g.term} ${g.definition}`.toLowerCase().includes(q.toLowerCase())),
    [glossary, q],
  );
  if (!glossary.length) {
    return <EmptyState icon={<NoteIcon size={22} />} title="No glossary terms found" body="This text has no clear definition patterns. The revision notes cover the same ground." />;
  }
  return (
    <Card className="space-y-3">
      <div className="relative">
        <SearchIcon size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink3" />
        <input className="input pl-9" placeholder="Search terms…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search glossary" />
      </div>
      <dl className="divide-y divide-line">
        {filtered.map((g, i) => (
          <div key={`${g.term}-${i}`} className="py-3">
            <dt className="text-sm font-bold">{g.term}</dt>
            <dd className="mt-0.5 text-sm leading-6 text-ink2">{g.definition}</dd>
          </div>
        ))}
        {!filtered.length ? <p className="py-4 text-center text-sm text-ink3">No term matches “{q}”.</p> : null}
      </dl>
    </Card>
  );
}

function CardsTab({ cards, busy, onMore, materialId }: { cards: CardRow[]; busy: string | null; onMore: () => void; materialId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink2">{cards.length} cards · review them in the flashcard queue.</p>
        <div className="flex gap-1.5">
          <Link href="/practice/flashcards" className="btn-sm btn-outline"><CardsIcon size={15} /> Review</Link>
          <button type="button" className="btn-sm btn-primary" onClick={onMore} disabled={busy !== null}>
            {busy === "cards" ? "Adding…" : "Add 12 more"}
          </button>
        </div>
      </div>
      {!cards.length ? (
        <EmptyState icon={<CardsIcon size={22} />} title="No cards yet" body="Generate a set from this material — cloze and definition cards are built from the sentences that carry the facts." action={{ label: "Add cards", onClick: onMore }} />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setOpen(open === c.id ? null : c.id)}
              className={cn("card p-3.5 text-left transition hover:border-brand/50", open === c.id && "border-brand bg-brand-soft/30")}
              aria-expanded={open === c.id}
            >
              <div className="mb-1 flex items-center gap-1.5">
                <Pill tone={c.leech ? "bad" : "neutral"}>{c.leech ? "Leech" : c.type}</Pill>
                {c.reps === 0 ? <Pill tone="brand">New</Pill> : <span className="text-[0.6875rem] text-ink3">seen {c.reps}×</span>}
              </div>
              <p className="text-sm font-semibold leading-6">{c.front}</p>
              {open === c.id ? <p className="mt-2 border-t border-line pt-2 text-sm text-ink2">{c.back}</p> : null}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-ink3">Material reference: {materialId}</p>
    </div>
  );
}

function AskTab({ materialId, title }: { materialId: string; title: string }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ answer: string; sources: { page: number; heading: string; quote: string }[]; confidence: string; mode: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const ask = async () => {
    if (question.trim().length < 3) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const res = await post<{ answer: string; sources: { page: number; heading: string; quote: string }[]; confidence: string; mode: string }>(`/api/materials/${materialId}/ask`, { question });
      setAnswer(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const saveCard = async () => {
    if (!answer) return;
    try {
      await put("/api/ask", { front: question, back: answer.answer, materialId, sourceRef: answer.sources[0] ? `Page ${answer.sources[0].page}` : null });
      setSaved(true);
    } catch {
      setError("Could not save that card.");
    }
  };

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <h2 className="font-display text-base font-bold">Ask “{title.slice(0, 50)}…”</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input flex-1"
            placeholder="e.g. What does the chapter say about the 42nd Amendment?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void ask(); }}
            aria-label="Question about this material"
          />
          <button type="button" className="btn-primary shrink-0" onClick={ask} disabled={busy || question.trim().length < 3}>
            {busy ? "Searching…" : "Ask"} <ArrowRight size={16} />
          </button>
        </div>
        <p className="text-xs text-ink3">Answers come only from this document's pages. If the answer is not there, it says so.</p>
        {error ? <ErrorNote message={error} /> : null}
      </Card>

      {answer ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={answer.mode === "grounded" ? "good" : "warn"}>{answer.mode === "grounded" ? `Grounded · ${answer.confidence} confidence` : "Not found in this material"}</Pill>
            <button type="button" className="btn-xs btn-outline ml-auto" onClick={saveCard} disabled={saved || !answer.sources.length}>
              {saved ? <><CheckIcon size={12} /> Saved</> : <><PlusIconSmall /> Save as card</>}
            </button>
          </div>
          <p className="whitespace-pre-line text-sm leading-7">{answer.answer}</p>
          {answer.sources.length ? (
            <div className="space-y-2 border-t border-line pt-2">
              <p className="text-xs font-bold uppercase tracking-wide text-ink3">Where this came from</p>
              {answer.sources.map((s, i) => (
                <div key={i} className="rounded-lg bg-surface2 p-2.5">
                  <p className="text-[0.6875rem] font-bold text-brand">Page {s.page} · {s.heading}</p>
                  <p className="mt-0.5 text-xs italic leading-5 text-ink2">“{s.quote}”</p>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

function PlusIconSmall() {
  return <span aria-hidden="true" className="text-sm font-bold">+</span>;
}

function QuizzesTab({
  material,
  quizzes,
  attempts,
  onNew,
}: {
  material: Material;
  quizzes: QuizRow[];
  attempts: AttemptRow[];
  onNew: () => void;
}) {
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold">Quiz this material</h2>
          <p className="text-xs text-ink2">Six question types: MCQ, true/false, fill-in, assertion–reason, match and short answer.</p>
        </div>
        <button type="button" className="btn-sm btn-primary" onClick={onNew}>
          <SparklesIcon size={15} /> Generate quiz
        </button>
      </Card>

      {quizzes.length ? (
        <div className="space-y-2">
          {quizzes.map((q) => {
            const attempt = attempts.find((a) => a.title === q.title);
            return (
              <div key={q.id} className="card flex flex-wrap items-center justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{q.title}</p>
                  <p className="text-xs text-ink3">{q.mode} · {q.timer_min ? `${q.timer_min} min` : "no timer"} · {fmtDate(q.created_at)}</p>
                </div>
                <div className="flex gap-1.5">
                  {attempt ? (
                    <Link href={`/attempt/${attempt.id}`} className="btn-xs btn-outline">Review · {Math.round(attempt.accuracy)}%</Link>
                  ) : null}
                  <Link href={`/practice/quiz/${q.id}`} className="btn-xs btn-primary">{attempt ? "Retake" : "Start"}</Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-line p-5 text-center text-sm text-ink2">
          No quiz from this material yet. Generate one — it is built from the same pages, so every answer is checkable.
        </p>
      )}

      {attempts.length ? (
        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Recent attempts</h2>
          <div className="space-y-1.5">
            {attempts.map((a) => (
              <Link key={a.id} href={`/attempt/${a.id}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-surface2">
                <span className="min-w-0 truncate">{a.title}</span>
                <span className="shrink-0 text-xs font-bold text-ink3">{Math.round(a.accuracy)}% · {relative(a.submitted_at)}</span>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
      <p className="text-xs text-ink3">Source: {material.title}</p>
    </div>
  );
}

function QuizBuilder({
  materialId,
  onStart,
  busy,
}: {
  materialId: string;
  onStart: (payload: { count: number; difficulty: string; mode: string; timerMin: number }) => void;
  busy: boolean;
}) {
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("mixed");
  const [mode, setMode] = useState<"practice" | "test">("practice");
  return (
    <div className="space-y-4">
      <Field label="Questions">
        <div className="flex flex-wrap gap-1.5">
          {[5, 10, 15, 20].map((n) => (
            <button key={n} type="button" className={cn("chip", count === n && "chip-active")} onClick={() => setCount(n)}>{n}</button>
          ))}
        </div>
      </Field>
      <Field label="Difficulty">
        <div className="flex flex-wrap gap-1.5">
          {["easy", "medium", "hard", "mixed"].map((d) => (
            <button key={d} type="button" className={cn("chip capitalize", difficulty === d && "chip-active")} onClick={() => setDifficulty(d)}>{d}</button>
          ))}
        </div>
      </Field>
      <Field label="Mode" hint="Practice shows the answer after each question. Test grades the whole set at the end.">
        <div className="flex flex-wrap gap-1.5">
          {(["practice", "test"] as const).map((m) => (
            <button key={m} type="button" className={cn("chip capitalize", mode === m && "chip-active")} onClick={() => setMode(m)}>{m}</button>
          ))}
        </div>
      </Field>
      <p className="rounded-lg bg-surface2 p-2.5 text-xs text-ink3">
        Built from this material. Generated questions are labelled Practice — never PYQ. Material ID {materialId.slice(-6)}.
      </p>
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => onStart({ count, difficulty, mode, timerMin: mode === "test" ? Math.ceil(count * 1.2) : 0 })}>
        {busy ? "Generating…" : `Generate ${count} questions`} <ArrowRight size={16} />
      </button>
    </div>
  );
}

function ReportSheet({ open, onClose, materialId, onDone }: { open: boolean; onClose: () => void; materialId: string; onDone: () => void }) {
  const [reason, setReason] = useState("Explanation is unclear");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasons = ["Answer seems wrong", "Explanation is unclear", "Question is ambiguous", "Typo or formatting problem", "Source or year is wrong", "Other"];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Report a problem"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await post("/api/reports", { materialId, reason, detail });
                setDetail("");
                onDone();
              } catch (err) {
                setError(err instanceof ApiError ? err.message : "Could not send the report.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Sending…" : "Send report"}
          </button>
        </>
      }
    >
      {error ? <ErrorNote message={error} /> : null}
      <Field label="What is wrong?">
        <div className="grid gap-1.5">
          {reasons.map((r) => (
            <button key={r} type="button" className={cn("option py-2.5", reason === r && "option-selected")} onClick={() => setReason(r)} aria-pressed={reason === r}>
              <span className={cn("mt-0.5 grid h-5 w-5 place-items-center rounded-full border", reason === r ? "border-brand bg-brand text-white" : "border-line")}>
                {reason === r ? <CheckIcon size={12} /> : null}
              </span>
              <span className="text-sm">{r}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Detail (optional)" hint="A sentence helps the reviewer fix it faster." htmlFor="report-detail">
        <textarea id="report-detail" className="input min-h-[90px]" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="The summary says X but page 4 says Y…" />
      </Field>
    </Sheet>
  );
}
