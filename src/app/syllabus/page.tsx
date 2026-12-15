"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Meter, PageSkeleton, Pill, Ring, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BookIcon, ChartIcon, CheckIcon, NoteIcon, RefreshIcon, SparklesIcon, TargetIcon, WarningIcon,
} from "@/components/icons";
import { ApiError, patch, pct, useApi, cn } from "@/lib/client";

type Topic = {
  id: string;
  topic: string;
  weight: number;
  status: "not_started" | "learning" | "revised" | "mastered";
  pyqCount: number;
  mastery: number | null;
  attempts: number;
};

type Subject = { subject: string; topics: Topic[]; done: number; total: number; pyq: number; coverage: number };

type Payload = {
  needsExam?: boolean;
  exam: { id: string; name: string; short: string } | null;
  subjects: Subject[];
  coverage: number;
  totalTopics: number;
  doneTopics: number;
  pyqLoaded: number;
  note: string | null;
};

const STATUSES: { id: Topic["status"]; label: string; tone: "neutral" | "brand" | "warn" | "good" }[] = [
  { id: "not_started", label: "Not started", tone: "neutral" },
  { id: "learning", label: "Learning", tone: "brand" },
  { id: "revised", label: "Revised", tone: "warn" },
  { id: "mastered", label: "Mastered", tone: "good" },
];

const STATUS_LABEL: Record<Topic["status"], string> = {
  not_started: "Not started",
  learning: "Learning",
  revised: "Revised",
  mastered: "Mastered",
};

export default function SyllabusPage() {
  return (
    <AppShell title="Syllabus">
      <Syllabus />
    </AppShell>
  );
}

function Syllabus() {
  const data = useApi<Payload>("/api/syllabus");
  const flash = useFlash();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Topic["status"]>("all");
  const [busy, setBusy] = useState<string | null>(null);

  const subjects = useMemo(() => {
    const list = data.data?.subjects ?? [];
    return list
      .map((s) => ({
        ...s,
        topics: s.topics.filter(
          (t) =>
            (filter === "all" || t.status === filter) &&
            (!query || t.topic.toLowerCase().includes(query.toLowerCase())),
        ),
      }))
      .filter((s) => s.topics.length || (!query && filter === "all"));
  }, [data.data, filter, query]);

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  if (d.needsExam || !d.exam) {
    return (
      <EmptyState
        icon={<TargetIcon size={24} />}
        title="Pick an exam to track its syllabus"
        body="The tracker is built from the official syllabus for your exam, with weights that drive the planner. Set the exam once and every tick here changes what the plan prioritises."
        action={{ label: "Set up my exam", href: "/onboarding" }}
        secondary={{ label: "Back home", href: "/home" }}
      />
    );
  }

  const setStatus = async (topic: Topic, status: Topic["status"]) => {
    setBusy(topic.id);
    try {
      await patch("/api/syllabus", { topicId: topic.id, status });
      flash.show(`${topic.topic} marked ${STATUS_LABEL[status].toLowerCase()}.`);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not update that topic.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const counts = {
    not_started: d.subjects.reduce((n, s) => n + s.topics.filter((t) => t.status === "not_started").length, 0),
    learning: d.subjects.reduce((n, s) => n + s.topics.filter((t) => t.status === "learning").length, 0),
    revised: d.subjects.reduce((n, s) => n + s.topics.filter((t) => t.status === "revised").length, 0),
    mastered: d.subjects.reduce((n, s) => n + s.topics.filter((t) => t.status === "mastered").length, 0),
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Syllabus tracker</h1>
          <p className="mt-0.5 text-sm text-ink2">
            {d.exam.short} · {d.doneTopics}/{d.totalTopics} topics touched · coverage drives the planner's priorities.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link href="/planner" className="btn-sm btn-outline"><CalendarSmall /> Planner</Link>
          <Link href="/practice/quiz" className="btn-sm btn-primary"><SparklesIcon size={15} /> Quiz a topic</Link>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr] lg:items-start">
        <Card className="flex flex-col items-center text-center">
          <Ring value={d.coverage} size={104} stroke={9} tone={d.coverage >= 70 ? "good" : d.coverage >= 35 ? "warn" : "brand"} label={`${d.coverage}%`} />
          <p className="mt-2 text-sm font-bold">Syllabus coverage</p>
          <p className="text-xs text-ink3">{d.doneTopics} of {d.totalTopics} topics started or done</p>
          <div className="mt-3 w-full space-y-1.5">
            {STATUSES.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-ink2">
                  <span className={cn("h-2 w-2 rounded-full", s.id === "mastered" ? "bg-good" : s.id === "revised" ? "bg-warn" : s.id === "learning" ? "bg-brand" : "bg-line")} />
                  {s.label}
                </span>
                <span className="font-bold tabular-nums">{counts[s.id]}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.6875rem] leading-5 text-ink3">
            “Touched” means learning, revised or mastered. A tick here does not fake mastery — accuracy still comes from attempts.
          </p>
        </Card>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Topics" value={d.totalTopics} hint={`${d.subjects.length} subjects`} icon={<BookIcon size={16} />} />
            <Stat label="Coverage" value={pct(d.coverage)} hint="started or done" tone={d.coverage >= 60 ? "good" : "warn"} icon={<ChartIcon size={16} />} />
            <Stat label="Official PYQs" value={d.pyqLoaded} hint={d.pyqLoaded ? "loaded" : "none imported"} tone={d.pyqLoaded ? "good" : "warn"} icon={<TargetIcon size={16} />} />
            <Stat label="Mastered" value={counts.mastered} hint="self-reported" tone="brand" icon={<CheckIcon size={16} />} />
          </div>

          {d.note ? (
            <div className="flex items-start gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-xs text-brand">
              <WarningIcon size={15} className="mt-0.5 shrink-0" /> {d.note}
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              className="input flex-1"
              placeholder="Search a topic…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search syllabus topics"
            />
            <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
              <button type="button" className={cn("chip shrink-0", filter === "all" && "chip-active")} onClick={() => setFilter("all")}>All</button>
              {STATUSES.map((s) => (
                <button key={s.id} type="button" className={cn("chip shrink-0", filter === s.id && "chip-active")} onClick={() => setFilter(s.id)} aria-pressed={filter === s.id}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {!subjects.length ? (
            <EmptyState
              icon={<BookIcon size={24} />}
              title={query ? `No topic matches “${query}”` : "No topics in this filter"}
              body={query ? "Try a shorter word, or clear the search to see the full syllabus." : "Every topic in this group is either done or hidden by the current filter."}
              action={{ label: "Clear filters", onClick: () => { setQuery(""); setFilter("all"); } }}
            />
          ) : (
            subjects.map((subject) => (
              <Card key={subject.subject} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold">{subject.subject}</h2>
                    <p className="text-xs text-ink3">{subject.done}/{subject.total} touched · {subject.topics.length} shown</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {subject.pyq > 0 ? <Pill tone="brand">{subject.pyq} PYQ</Pill> : null}
                    <span className={cn("text-sm font-bold tabular-nums", subject.coverage >= 70 ? "text-good" : subject.coverage >= 35 ? "text-warn" : "text-ink3")}>
                      {subject.coverage}%
                    </span>
                  </div>
                </div>
                <Meter value={subject.coverage} tone={subject.coverage >= 70 ? "good" : subject.coverage >= 35 ? "warn" : "brand"} />

                <div className="divide-y divide-line">
                  {subject.topics.map((topic) => (
                    <div key={topic.id} className="py-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold leading-5">{topic.topic}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.625rem] text-ink3">
                            <span className="rounded bg-surface2 px-1.5 py-0.5 font-bold">weight {topic.weight}/5</span>
                            {topic.pyqCount ? <span className="font-semibold text-brand">{topic.pyqCount} PYQ{ topic.pyqCount === 1 ? "" : "s" }</span> : <span>0 PYQs loaded</span>}
                            {topic.mastery != null ? (
                              <span className={cn("font-bold", topic.mastery < 50 ? "text-bad" : topic.mastery >= 75 ? "text-good" : "text-warn")}>
                                accuracy {Math.round(topic.mastery)}% over {topic.attempts}
                              </span>
                            ) : (
                              <span>no attempts</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1">
                          <select
                            className="input h-9 min-h-0 w-auto py-1 text-xs font-semibold"
                            value={topic.status}
                            disabled={busy === topic.id}
                            onChange={(e) => setStatus(topic, e.target.value as Topic["status"])}
                            aria-label={`Status for ${topic.topic}`}
                          >
                            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                          </select>
                          <Link href={`/practice/quiz?topic=${encodeURIComponent(topic.topic)}`} className="btn-xs btn-outline">Practise</Link>
                          <Link href={`/library?q=${encodeURIComponent(topic.topic)}`} className="rounded-lg p-1.5 text-ink3 hover:bg-surface2 hover:text-ink" aria-label={`Find material on ${topic.topic}`}>
                            <NoteIcon size={15} />
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <Link href="/progress" className="btn-outline"><ChartIcon size={15} /> See accuracy by topic</Link>
        <div className="flex flex-wrap gap-2">
          <Link href="/planner" className="btn-outline"><RefreshIcon size={15} /> Re-plan around coverage</Link>
          <Link href="/practice/quiz" className="btn-primary">Practise a weak topic <ArrowRight size={15} /></Link>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <p className="flex items-start gap-2">
          <TargetIcon size={14} className="mt-0.5 shrink-0" />
          PYQ frequency is counted only from official papers imported with a source URL. Until then every count reads zero on
          purpose — an invented number would be worse than a blank one.
        </p>
      </div>
    </div>
  );
}

function CalendarSmall() {
  return <span aria-hidden="true" className="text-sm">▦</span>;
}
