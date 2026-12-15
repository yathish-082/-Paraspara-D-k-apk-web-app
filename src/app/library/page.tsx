"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Field, PageSkeleton, Pill, Sheet, Flash, useFlash } from "@/components/ui";
import {
  BookIcon, UploadIcon, SearchIcon, PlusIcon, ArrowRight, CardsIcon, SparklesIcon, NoteIcon, MapIcon, TargetIcon,
  ClockIcon, WarningIcon, DownloadIcon,
} from "@/components/icons";
import { ApiError, relative, upload, useApi, cn } from "@/lib/client";

type Material = {
  id: string;
  title: string;
  kind: string;
  subject: string;
  topics: string[];
  folder: string;
  status: string;
  progress: number;
  page_count: number;
  word_count: number;
  generated: string;
  hasGenerated: boolean;
  offline: number;
  bookmarked: number;
  created_at: string;
  cardCount: number;
  dueCount: number;
};

type List = {
  materials: Material[];
  folders: { folder: string; n: number }[];
  total: number;
  query: string;
};

export default function LibraryPage() {
  return (
    <AppShell title="Library">
      <Suspense fallback={<LibraryFallback />}>
        <Library />
      </Suspense>
    </AppShell>
  );
}

function LibraryFallback() {
  return <PageSkeleton />;
}

const KIND_LABEL: Record<string, string> = {
  pdf: "PDF",
  docx: "DOCX",
  pptx: "PPTX",
  image: "Image / OCR",
  url: "Web page",
  youtube: "YouTube",
  text: "Text",
};

function Library() {
  const params = useSearchParams();
  const router = useRouter();
  const initialQ = params.get("q") ?? "";
  const [query, setQuery] = useState(initialQ);
  const [folder, setFolder] = useState("all");
  const [open, setOpen] = useState(false);
  const flash = useFlash();

  const list = useApi<List>(
    `/api/materials?${new URLSearchParams({ ...(query ? { q: query } : {}), folder }).toString()}`,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Your library</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Upload once. Get a summary, revision notes, a mind map, flashcards and quizzes from the same text.
          </p>
        </div>
        <button type="button" className="btn-primary btn-sm" onClick={() => setOpen(true)}>
          <PlusIcon size={17} /> Add material
        </button>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink3" />
          <input
            className="input pl-10"
            placeholder="Search title, subject or text…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search materials"
          />
        </div>
        <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" className={cn("chip shrink-0", folder === "all" && "chip-active")} onClick={() => setFolder("all")}>
            All
          </button>
          {(list.data?.folders ?? []).map((f) => (
            <button key={f.folder} type="button" className={cn("chip shrink-0", folder === f.folder && "chip-active")} onClick={() => setFolder(f.folder)}>
              {f.folder} <span className="text-ink3">{f.n || ""}</span>
            </button>
          ))}
        </div>
      </div>

      {list.loading ? (
        <PageSkeleton />
      ) : list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : !list.data?.materials.length ? (
        query || folder !== "all" ? (
          <EmptyState
            icon={<SearchIcon size={24} />}
            title="Nothing matches that search"
            body="Try a shorter word, clear the folder filter, or add the material now."
            action={{ label: "Clear filters", onClick: () => { setQuery(""); setFolder("all"); } }}
            secondary={{ label: "Add material", href: "/library" }}
          />
        ) : (
          <EmptyState
            icon={<UploadIcon size={24} />}
            title="Your library is empty"
            body="Add a PDF, a photo of handwritten notes, a web page, a YouTube lecture or just paste text. The study kit is built from the page it came from."
            action={{ label: "Add your first material", onClick: () => setOpen(true) }}
            secondary={{ label: "See the demo library", href: "/signin?demo=1" }}
          />
        )
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-ink3">
            <span>{list.data.total} material{list.data.total === 1 ? "" : "s"}</span>
            <span className="hidden sm:inline">Tap a card to open its study kit</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.data.materials.map((m) => (
              <Link key={m.id} href={`/library/${m.id}`} className="card group flex flex-col p-4 transition hover:border-brand/50 hover:shadow-pop">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                    <BookIcon size={18} />
                  </span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {m.status === "needs_transcript" ? <Pill tone="warn">Needs text</Pill> : m.status === "processing" ? <Pill tone="brand">Processing</Pill> : <Pill tone="good">Ready</Pill>}
                  </div>
                </div>
                <h2 className="line-clamp-2 font-display text-[0.9875rem] font-bold leading-6">{m.title}</h2>
                <p className="mt-0.5 truncate text-xs text-ink3">
                  {KIND_LABEL[m.kind] ?? m.kind} · {m.subject || "General"}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[0.6875rem] font-semibold text-ink3">
                  <span className="inline-flex items-center gap-1"><CardsIcon size={13} /> {m.cardCount} cards</span>
                  {m.dueCount ? <span className="inline-flex items-center gap-1 text-accent-ink"><ClockIcon size={13} /> {m.dueCount} due</span> : null}
                  <span className="ml-auto">{relative(m.created_at)}</span>
                </div>
                {m.status === "processing" ? (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(8, m.progress)}%` }} />
                  </div>
                ) : null}
              </Link>
            ))}
          </div>
        </>
      )}

      <UploadSheet
        open={open}
        onClose={() => setOpen(false)}
        onDone={(id, message) => {
          flash.show(message);
          setOpen(false);
          list.reload();
          router.push(`/library/${id}`);
        }}
      />
    </div>
  );
}

type UploadTab = "file" | "text" | "link";

function UploadSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (id: string, message: string) => void }) {
  const [tab, setTab] = useState<UploadTab>("file");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [folder, setFolder] = useState("General");
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const form = new FormData();
      if (tab === "file") {
        if (!file) throw new ApiError("Choose a file first.", 400);
        form.append("file", file);
      } else if (tab === "text") {
        if (text.trim().length < 40) throw new ApiError("Paste at least a paragraph (40+ characters).", 400);
        form.append("text", text.trim());
      } else {
        if (!/^https?:\/\//.test(link)) throw new ApiError("Paste a full link starting with https://", 400);
        form.append("url", link.trim());
      }
      if (title.trim()) form.append("title", title.trim());
      if (subject.trim()) form.append("subject", subject.trim());
      form.append("folder", folder.trim() || "General");

      const res = await upload<{ material: { id: string; status: string }; note?: string; needsTranscript: boolean }>("/api/materials", form);
      const id = res.material.id;
      onDone(
        id,
        res.needsTranscript
          ? "Saved. Add the text/transcript on the next screen to build the study kit."
          : "Added. Building the summary, notes and cards now.",
      );
      setFile(null);
      setText("");
      setLink("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed. Check the file size (max 25 MB) and connection.");
    } finally {
      setBusy(false);
    }
  };

  const kindHint =
    tab === "file"
      ? "PDF, DOCX, PPTX, PNG/JPG (OCR). Up to 25 MB."
      : tab === "text"
        ? "Paste notes, a chapter or a transcript. 40 characters minimum."
        : "A public article or a YouTube link. YouTube needs a transcript (we do not download audio).";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add material"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy}>
            {busy ? "Processing…" : "Add to library"} <ArrowRight size={16} />
          </button>
        </>
      }
    >
      <div className="tabbar">
        {(["file", "text", "link"] as UploadTab[]).map((t) => (
          <button key={t} type="button" className={cn("tab flex-1", tab === t && "tab-active")} onClick={() => setTab(t)}>
            {t === "file" ? "File" : t === "text" ? "Paste text" : "Link"}
          </button>
        ))}
      </div>

      {error ? <ErrorNote message={error} /> : null}

      {tab === "file" ? (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface2 px-4 py-8 text-center transition hover:border-brand">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface text-brand">
            <UploadIcon size={24} />
          </span>
          <span className="text-sm font-semibold">{file ? file.name : "Choose a PDF, DOCX, PPTX or image"}</span>
          <span className="text-xs text-ink3">
            {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB selected — tap to change` : "Tap to browse. OCR runs on images of notes."}
          </span>
          <input
            type="file"
            className="sr-only"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,.heic,.bmp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      ) : null}

      {tab === "text" ? (
        <Field label="Paste the text" hint="Chapter, class notes or a lecture transcript. Lines that look like headings become chapters." htmlFor="paste">
          <textarea
            id="paste"
            className="input min-h-[180px] resize-y"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Paste here…\n\nTip: keep headings on their own line so the notes have structure."}
          />
        </Field>
      ) : null}

      {tab === "link" ? (
        <Field label="Public link" hint="Articles are fetched and cleaned. YouTube needs a transcript you paste in the next step." htmlFor="link">
          <input id="link" type="url" className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://example.com/article or https://youtube.com/watch?v=…" />
        </Field>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title (optional)" htmlFor="mat-title">
          <input id="mat-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto-named from the file" />
        </Field>
        <Field label="Subject (optional)" htmlFor="mat-subject">
          <input id="mat-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Auto-detected" />
        </Field>
      </div>
      <Field label="Folder" htmlFor="mat-folder">
        <input id="mat-folder" className="input" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="General" />
      </Field>

      <p className="flex items-start gap-2 rounded-xl bg-surface2 p-3 text-xs text-ink2">
        <WarningIcon size={15} className="mt-0.5 shrink-0 text-warn" />
        {kindHint} Your files stay in this app's own storage; PDFs are parsed on the server, not uploaded to a third party.
      </p>
    </Sheet>
  );
}
