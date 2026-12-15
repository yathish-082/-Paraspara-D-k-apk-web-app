"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, ErrorNote, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, CalendarIcon, CheckIcon, ClockIcon, InfoIcon, TargetIcon, TrophyIcon, WarningIcon, ChartIcon,
  PlayIcon,
} from "@/components/icons";
import { ApiError, fmtDateTime, post, relative, useApi, useMe, pct, cn, minutesLabel } from "@/lib/client";

type Paper = {
  id: string;
  name: string;
  size: number;
  durationMin: number;
  negative: number;
  available: number;
  matched: number;
  pyq: number;
  quickReady: number;
  fullReady: boolean;
};

type ExamRow = {
  id: string;
  name: string;
  short: string;
  family: string;
  body: string;
  state: string | null;
  subjects: string[];
  papers: Paper[];
};

type Payload = {
  exams: ExamRow[];
  families: { id: string; name: string }[];
  attempts: {
    id: string; title: string; exam_id: string; exam_name: string; score: number; max_score: number;
    correct: number; wrong: number; skipped: number; accuracy: number; submitted_at: string; kind: string; duration_sec: number;
  }[];
  topics: { subject: string; topic: string; n: number }[];
  years: { year: number; n: number }[];
  pyqLoaded: number;
};

export default function MocksPage() {
  return (
    <AppShell title="Mock Test Centre">
      <Mocks />
    </AppShell>
  );
}

function Mocks() {
  const data = useApi<Payload>("/api/mocks");
  const me = useMe();
  const router = useRouter();
  const flash = useFlash();
  const [family, setFamily] = useState("All");
  const [examId, setExamId] = useState("");
  const [difficulty, setDifficulty] = useState("mixed");
  const [year, setYear] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!examId && data.data) {
      const preferred = me.me?.profile?.exam_id;
      const found = preferred && data.data.exams.some((e) => e.id === preferred) ? preferred : data.data.exams[0]?.id ?? "";
      setExamId(found);
    }
  }, [data.data, examId, me.me?.profile?.exam_id]);

  const exams = useMemo(() => {
    const list = data.data?.exams ?? [];
    return family === "All" ? list : list.filter((e) => e.family === family);
  }, [data.data, family]);

  const exam = data.data?.exams.find((e) => e.id === examId) ?? null;
  const topics = useMemo(() => {
    const all = data.data?.topics ?? [];
    if (!exam) return [];
    return all.filter((t) => exam.subjects.includes(t.subject));
  }, [data.data, exam]);

  const start = async (paper: Paper, format: "quick" | "full") => {
    if (!exam) return;
    const key = `${paper.id}-${format}`;
    setBusy(key);
    flash.clear();
    try {
      const res = await post<{ mock: { id: string } }>("/api/mocks", {
        examId: exam.id,
        paperId: paper.id,
        format,
        count: 50,
        filter: {
          difficulty: difficulty === "mixed" ? undefined : difficulty,
          year: year ? Number(year) : undefined,
          topic: topic || undefined,
        },
      });
      router.push(`/mocks/${res.mock.id}`);
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not create that mock. Try clearing the filters.", "bad");
      setBusy(null);
    }
  };

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  const best = d.attempts.filter((a) => a.kind === "mock").slice(0, 1)[0];
  const avg = d.attempts.filter((a) => a.kind === "mock" && a.max_score > 0);
  const avgPct = avg.length ? avg.reduce((s, a) => s + (a.score / a.max_score) * 100, 0) / avg.length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Mock Test Centre</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Real pattern, real timer, real negative marking. Results show rank, cut-off and every explanation.
          </p>
        </div>
        {best ? (
          <Link href={`/attempt/${best.id}`} className="btn-sm btn-outline">
            Last mock: {Math.round((best.score / Math.max(1, best.max_score)) * 100)}% <ArrowRight size={14} />
          </Link>
        ) : null}
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      {d.pyqLoaded === 0 ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-brand">
          <InfoIcon size={17} className="mt-0.5 shrink-0" />
          <p>
            <b>No official previous-year papers are loaded yet.</b> Every mock below is built from clearly-labelled{" "}
            <b>practice</b> questions in the official pattern. A mock will never call itself PYQ unless the paper was
            imported from an official source with a URL.
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-good/40 bg-good-soft px-4 py-3 text-sm text-good">
          <CheckIcon size={17} className="mt-0.5 shrink-0" />
          <p>{d.pyqLoaded} official PYQ{d.pyqLoaded === 1 ? "" : "s"} loaded. Papers without an imported official set are still practice-pattern and say so on the instructions screen.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Mocks taken" value={d.attempts.filter((a) => a.kind === "mock").length} hint="all time" icon={<TrophyIcon size={17} />} />
        <Stat label="Average score" value={avg.length ? pct(avgPct) : "—"} hint="best attempt basis" tone="brand" />
        <Stat label="Official PYQs" value={d.pyqLoaded} hint={d.pyqLoaded ? "checkable" : "none loaded"} tone={d.pyqLoaded ? "good" : "warn"} />
        <Stat label="Exams" value={d.exams.length} hint="with paper patterns" icon={<TargetIcon size={17} />} />
      </div>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="scroll-x flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" className={cn("chip shrink-0", family === "All" && "chip-active")} onClick={() => setFamily("All")}>All exams</button>
          {d.families.map((f) => (
            <button key={f.id} type="button" className={cn("chip shrink-0", family === f.name && "chip-active")} onClick={() => setFamily(f.name)}>
              {f.name}
            </button>
          ))}
        </div>
        <select className="input lg:ml-auto lg:w-72" value={examId} onChange={(e) => { setExamId(e.target.value); setTopic(""); }} aria-label="Choose an exam">
          {exams.map((e) => (
            <option key={e.id} value={e.id}>{e.short} — {e.name}</option>
          ))}
          {!exams.length ? <option value="">No exam in this family</option> : null}
        </select>
      </div>

      {exam ? (
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-3">
            {exam.papers.map((paper) => (
              <Card key={paper.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold">{paper.name}</h2>
                    <p className="text-xs text-ink3">
                      {paper.size} questions · {minutesLabel(paper.durationMin)} ·{" "}
                      {paper.negative > 0 ? `−${paper.negative} per wrong` : "no negative marking"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {paper.pyq > 0 ? <Pill tone="brand">{paper.pyq} PYQ</Pill> : <Pill tone="neutral">Practice only</Pill>}
                    {paper.fullReady ? <Pill tone="good">Full length ready</Pill> : <Pill tone="warn">{paper.size - (paper.available + paper.matched) > 0 ? `${paper.size - (paper.available + paper.matched)} short of full` : "Short"}</Pill>}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-surface2 px-2 py-2">
                    <div className="font-display text-base font-bold tabular-nums">{paper.available + paper.matched}</div>
                    <div className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink3">verified</div>
                  </div>
                  <div className="rounded-lg bg-surface2 px-2 py-2">
                    <div className="font-display text-base font-bold tabular-nums">{Math.min(50, paper.quickReady)}</div>
                    <div className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink3">quick set</div>
                  </div>
                  <div className="rounded-lg bg-surface2 px-2 py-2">
                    <div className="font-display text-base font-bold tabular-nums">{paper.durationMin}</div>
                    <div className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink3">minutes</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={!paper.quickReady || busy !== null}
                    onClick={() => start(paper, "quick")}
                  >
                    {busy === `${paper.id}-quick` ? "Building…" : `Start ${Math.min(50, paper.quickReady)}-question mock`} <PlayIcon size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-outline btn-sm"
                    disabled={!paper.fullReady || busy !== null}
                    onClick={() => start(paper, "full")}
                    title={paper.fullReady ? `Full ${paper.size}-question, ${paper.durationMin}-minute paper` : "Import the official paper in Admin to unlock the full length."}
                  >
                    {busy === `${paper.id}-full` ? "Building…" : `Full length (${paper.size})`} <ClockIcon size={14} />
                  </button>
                  {!paper.quickReady ? (
                    <span className="self-center text-xs text-warn">No verified questions for this paper yet — import a paper or add practice questions.</span>
                  ) : null}
                </div>
              </Card>
            ))}

            {!exam.papers.length ? (
              <Card><p className="text-sm text-ink2">This exam has no paper pattern defined yet. Pick another exam, or add the pattern in Admin.</p></Card>
            ) : null}
          </div>

          <div className="space-y-4">
            <Card>
              <h2 className="mb-2 font-display text-base font-bold">Filters</h2>
              <div className="space-y-3">
                <div>
                  <span className="label">Difficulty</span>
                  <div className="flex flex-wrap gap-1.5">
                    {["mixed", "easy", "medium", "hard"].map((x) => (
                      <button key={x} type="button" className={cn("chip capitalize", difficulty === x && "chip-active")} onClick={() => setDifficulty(x)}>{x}</button>
                    ))}
                  </div>
                </div>
                {d.years.length ? (
                  <div>
                    <span className="label">Official paper year</span>
                    <select className="input" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Filter by year">
                      <option value="">Any year</option>
                      {d.years.map((y) => <option key={y.year} value={y.year}>{y.year} ({y.n})</option>)}
                    </select>
                  </div>
                ) : null}
                {topics.length ? (
                  <div>
                    <span className="label">Topic</span>
                    <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic">
                      <option value="">Any topic</option>
                      {topics.map((t) => <option key={`${t.subject}-${t.topic}`} value={t.topic}>{t.topic} ({t.n})</option>)}
                    </select>
                  </div>
                ) : null}
                <p className="text-xs text-ink3">
                  Filters apply to the next mock only. If too few questions match, the app says so instead of quietly
                  filling the paper with unrelated questions.
                </p>
              </div>
            </Card>

            <Card>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold">Recent attempts</h2>
                <Link href="/progress" className="text-xs font-bold text-brand">Analytics</Link>
              </div>
              {!d.attempts.length ? (
                <div className="rounded-xl border border-dashed border-line p-3 text-center">
                  <p className="text-sm font-semibold">No attempt yet</p>
                  <p className="mt-0.5 text-xs text-ink3">Start with a 12-question quick mock to see the flow.</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {d.attempts.slice(0, 6).map((a) => (
                    <Link key={a.id} href={`/attempt/${a.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2.5 py-2 hover:bg-surface2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{a.title}</p>
                        <p className="text-[0.625rem] text-ink3">{fmtDateTime(a.submitted_at)} · {minutesLabel(Math.round(a.duration_sec / 60))}</p>
                      </div>
                      <span className={cn("shrink-0 text-xs font-bold tabular-nums", a.accuracy >= 60 ? "text-good" : a.accuracy >= 40 ? "text-warn" : "text-bad")}>
                        {Math.round(a.accuracy)}%
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
              <p className="flex items-start gap-2">
                <WarningIcon size={14} className="mt-0.5 shrink-0" />
                Cut-offs shown after a mock are <b>indicative</b>. Confirm them with the official notification for your
                category and year — they change every cycle.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <p className="rounded-xl bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <b className="text-ink2">Two kinds of mock:</b> quick sets draw up to 50 verified questions and scale the timer
        proportionally; full length uses the official count, duration and negative marking. If the bank has fewer
        questions than the official paper, the full-length button stays locked rather than pretending.
      </p>
    </div>
  );
}
