"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, ErrorNote, PageSkeleton, Pill, Stat } from "@/components/ui";
import {
  ArrowRight, BoltIcon, BookIcon, CheckIcon, InfoIcon, RefreshIcon, ShieldIcon, SparklesIcon, WarningIcon,
} from "@/components/icons";
import { fmtDateTime, useApi, cn } from "@/lib/client";

type Service = {
  role: string;
  healthy: boolean;
  url?: string;
  latencyMs?: number;
  mode?: string;
  detail?: unknown;
  error?: string | null;
  fallback: string;
};

type Health = {
  generatedAt: string;
  node: { version: string; role: string; healthy: boolean; database: string };
  typescript: { role: string; healthy: boolean; mode: string };
  java: Service;
  cpp: Service;
  swift: Service;
  aiProvider: string;
  verification: { pyqLoaded: boolean; note: string };
};

export default function EnginePage() {
  return (
    <AppShell title="Engine & data">
      <Engine />
    </AppShell>
  );
}

const SERVICE_LABEL: Record<string, string> = {
  java: "Java microservice",
  cpp: "C++ native core",
  swift: "Swift iOS kit",
};

function Engine() {
  const data = useApi<Health>("/api/engine/health");

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  const services: { key: string; s: Service }[] = [
    { key: "java", s: d.java },
    { key: "cpp", s: d.cpp },
    { key: "swift", s: d.swift },
  ];
  const healthyCount = services.filter((x) => x.s.healthy).length;
  const localEngine = d.aiProvider === "local-engine" || d.aiProvider === "local";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Engine & data</h1>
          <p className="mt-0.5 text-sm text-ink2">
            What actually runs behind Paraspara Dīkṣā, what is optional, and what happens when a service is down.
          </p>
        </div>
        <button type="button" className="btn-sm btn-outline" onClick={data.reload}>
          <RefreshIcon size={15} /> Re-probe
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Platform" value={`Node ${d.node.version.replace(/^v/, "")}`} hint="runtime" tone="brand" icon={<BoltIcon size={16} />} />
        <Stat label="Language" value="TypeScript" hint="UI + API + engines" tone="good" icon={<CheckIcon size={16} />} />
        <Stat label="Accelerators" value={`${healthyCount}/${services.length}`} hint="optional services up" tone={healthyCount ? "good" : "warn"} icon={<SparklesIcon size={16} />} />
        <Stat label="AI provider" value={localEngine ? "Local engine" : "OpenAI" } hint={localEngine ? "no key, no data leaves" : "api key set"} icon={<ShieldIcon size={16} />} />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-brand">
        <InfoIcon size={17} className="mt-0.5 shrink-0" />
        <p>
          Paraspara Dīkṣā never depends on an external AI service to work. The summaries, flashcards, quizzes and answer feedback run on a
          built-in study engine. Java, C++ and Swift are accelerators and mobile hosts — if they are offline, the TypeScript engine
          answers instead and nothing breaks.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card>
            <h2 className="mb-1 font-display text-base font-bold">Always-on core</h2>
            <p className="mb-3 text-xs text-ink3">These have no fallback because they are the product.</p>
            <div className="space-y-2">
              <CoreRow
                title="Next.js + React"
                lang="TypeScript / React"
                role={d.typescript.role}
                healthy={d.typescript.healthy}
                note={d.typescript.mode}
              />
              <CoreRow
                title={`Node ${d.node.version}`}
                lang="Node.js"
                role={d.node.role}
                healthy={d.node.healthy}
                note={`Database: ${d.node.database}`}
              />
            </div>
          </Card>

          <Card>
            <h2 className="mb-1 font-display text-base font-bold">Optional polyglot services</h2>
            <p className="mb-3 text-xs text-ink3">Each one has a working fallback. Healthy means it responded within the 800ms probe.</p>
            <div className="space-y-2">
              {services.map(({ key, s }) => (
                <div key={key} className={cn("rounded-xl border p-3", s.healthy ? "border-good/40 bg-good-soft/40" : "border-line")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold", s.healthy ? "bg-good text-white" : "bg-surface2 text-ink3")}>
                      {s.healthy ? <CheckIcon size={14} /> : "—"}
                    </span>
                    <p className="text-sm font-bold">{SERVICE_LABEL[key] ?? key}</p>
                    <Pill tone={s.healthy ? "good" : "neutral"}>{s.healthy ? `up · ${s.latencyMs}ms` : "not running"}</Pill>
                    {s.url ? <span className="ml-auto text-[0.625rem] text-ink3">{s.url}</span> : null}
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-ink2">{s.role}</p>
                  {s.error ? <p className="mt-1 text-[0.6875rem] text-ink3">Status: {s.error}</p> : null}
                  {!s.healthy ? (
                    <p className="mt-1.5 rounded-lg bg-surface2 px-2.5 py-1.5 text-[0.6875rem] leading-5 text-ink3">
                      <b className="text-ink2">Fallback:</b> {s.fallback}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[0.6875rem] leading-5 text-ink3">
              The C++ core compiles into the Android APK through the NDK and is used for SM-2 scheduling and score maths. The Swift kit is an
              iOS companion; it cannot be bundled into an APK, which is why the web app is the iOS delivery.
            </p>
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">How the study engine works</h2>
            <ul className="space-y-2 text-sm text-ink2">
              {[
                ["Summaries & notes", "TF-IDF and BM25 ranking pick the sentences that carry the most signal — extractive, so every sentence is traceable to your page."],
                ["Flashcards", "Cloze deletions and definition pairs are built from your own text, then scheduled with SM-2 and leech detection."],
                ["Quizzes", "Six question shapes, each checked by a verification pass; ambiguous items are dropped rather than guessed."],
                ["Answer writing", "A transparent rubric scores length, structure, directive, coverage and clarity — never an invented examiner mark."],
                ["Ask the document", "Answers are grounded in your uploaded chunks with sentence-level citations; arithmetic is computed, not generated."],
              ].map(([k, v]) => (
                <li key={k} className="rounded-xl border border-line p-2.5">
                  <p className="text-xs font-bold">{k}</p>
                  <p className="mt-0.5 text-[0.6875rem] leading-5 text-ink3">{v}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">
              An OpenAI key can be added later through <code>OPENAI_API_KEY</code>. When present, the same routes call the model but keep the
              local engine as the fallback, so a bad network never leaves a screen empty.
            </p>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><ShieldIcon size={16} /> Your data</h2>
            <ul className="space-y-2 text-sm text-ink2">
              {[
                "Passwords are salted and hashed with scrypt; the plain password is never stored or logged.",
                "Sessions are random cookies with an expiry; signing out revokes them.",
                "Uploaded files and extracted text belong to your account only. No training on your material.",
                "The mentor link is read-only, revocable, and hides email, phone and individual answers.",
                "Payments run in sandbox mode: no card number is accepted, only a masked hint is stored.",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2 leading-6"><CheckIcon size={14} className="mt-1 shrink-0 text-good" /> {t}</li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><WarningIcon size={16} /> Question honesty</h2>
            <p className="text-sm leading-6 text-ink2">{d.verification.note}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="badge-practice">Practice · authored</span>
              <span className="badge-pyq">PYQ · official only</span>
            </div>
            <div className="mt-2.5 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">
              PYQ frequency, cut-off comparisons and rank are all labelled as indicators. Nothing invented is ever shown as a previous-year paper.
            </div>
            <Link href="/admin" className="btn-sm btn-outline mt-2.5 w-full"><ShieldIcon size={14} /> Open review queue <ArrowRight size={13} /></Link>
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Go deeper</h2>
            <div className="space-y-1.5">
              {[
                { href: "/offline", label: "Offline & app", hint: "Install, downloads, low data", Icon: BoltIcon },
                { href: "/profile", label: "Profile & settings", hint: "Language, theme, billing", Icon: SparklesIcon },
                { href: "/progress", label: "Progress analytics", hint: "Accuracy and weak topics", Icon: BookIcon },
              ].map((x) => (
                <Link key={x.href} href={x.href} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-surface2">
                  <x.Icon size={16} className="shrink-0 text-brand" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{x.label}</span>
                  <span className="shrink-0 text-[0.625rem] text-ink3">{x.hint}</span>
                </Link>
              ))}
            </div>
          </Card>

          <p className="text-center text-[0.625rem] text-ink3">Probed {fmtDateTime(d.generatedAt)}</p>
        </div>
      </div>
    </div>
  );
}

function CoreRow({ title, lang, role, healthy, note }: { title: string; lang: string; role: string; healthy: boolean; note: string }) {
  return (
    <div className="rounded-xl border border-good/40 bg-good-soft/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-good text-white"><CheckIcon size={14} /></span>
        <p className="text-sm font-bold">{title}</p>
        <Pill tone="good">healthy</Pill>
        <span className="ml-auto text-[0.625rem] font-semibold text-ink3">{lang}</span>
      </div>
      <p className="mt-1.5 text-xs leading-5 text-ink2">{role}</p>
      <p className="mt-1 text-[0.6875rem] text-ink3">{note}</p>
      {!healthy ? <p className="mt-1 text-[0.6875rem] text-warn">A health probe reported a problem. Reload before trusting results.</p> : null}
    </div>
  );
}
