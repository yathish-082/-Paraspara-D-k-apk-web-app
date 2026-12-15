"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BookIcon, CheckIcon, ChevronLeft, FlameIcon, HeartIcon, MessageIcon, RefreshIcon, SearchIcon,
  SparklesIcon, TargetIcon, TrashIcon, TrophyIcon, UsersIcon, WarningIcon,
} from "@/components/icons";
import { ApiError, del, fmtDateTime, post, relative, useApi, cn } from "@/lib/client";

type Room = { id: string; name: string; topic: string; emoji: string; messages7d?: number };

type HubPayload = {
  rooms: Room[];
  recent: { id: string; question_id: string; author: string; body: string; created_at: string; stem: string | null; subject: string | null; topic: string | null; preview: string }[];
  rules: string[];
};

type RoomPayload = {
  room: Room;
  messages: { id: string; user_id: string; author: string; body: string; created_at: string; mine: boolean }[];
  todayCount: number;
  rule: string;
};

type BoardPayload = {
  scope: string;
  leaderboard: { rank: number; name: string; xp: number; streak: number; you: boolean; plan: string }[];
  me: { xp: number; streak: number; rank: number | null; aheadOf: number };
  note: string;
};

type ThreadPayload = {
  question: { id: string; stem: string; subject: string; topic: string; options: string[]; explanation: string | null; isPyq: boolean } | null;
  messages: { id: string; user_id: string; author: string; body: string; status: string; created_at: string; mine: boolean }[];
  count: number;
};

type Tab = "hub" | "rooms" | "board";

export default function CommunityPage() {
  return (
    <AppShell title="Community">
      <Suspense fallback={<PageSkeleton />}>
        <Community />
      </Suspense>
    </AppShell>
  );
}

function Community() {
  const params = useSearchParams();
  const questionId = params.get("questionId");
  const initialRoom = params.get("room");
  const [tab, setTab] = useState<Tab>(initialRoom ? "rooms" : "hub");
  const [roomId, setRoomId] = useState<string | null>(initialRoom);

  if (questionId) return <QuestionThread questionId={questionId} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Community</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Study rooms for accountability, a calm XP leaderboard, and question discussions that stay on the question.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-sm btn-outline" onClick={() => setTab("board")}>
            <TrophyIcon size={15} /> Leaderboard
          </button>
          <button type="button" className="btn-sm btn-primary" onClick={() => { setTab("rooms"); }}>
            <UsersIcon size={15} /> Study rooms
          </button>
        </div>
      </div>

      <div className="tabbar">
        {([
          ["hub", "Hub", GridTab],
          ["rooms", "Study rooms", UsersIcon],
          ["board", "Leaderboard", TrophyIcon],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cn("tab", tab === id && "tab-active")} onClick={() => setTab(id as Tab)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "hub" ? <Hub onOpenRoom={(id) => { setRoomId(id); setTab("rooms"); }} onBoard={() => setTab("board")} /> : null}
      {tab === "rooms" ? <Rooms roomId={roomId} setRoomId={setRoomId} /> : null}
      {tab === "board" ? <Board /> : null}
    </div>
  );
}

function GridTab(p: { size?: number }) {
  return <SparklesIcon {...p} />;
}

/* ---------------------------------- Hub ---------------------------------- */

function Hub({ onOpenRoom, onBoard }: { onOpenRoom: (id: string) => void; onBoard: () => void }) {
  const data = useApi<HubPayload>("/api/community?mode=hub");

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Study rooms</h2>
            <span className="text-xs text-ink3">Pick a room and check in</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {d.rooms.map((r) => (
              <button key={r.id} type="button" onClick={() => onOpenRoom(r.id)} className="card flex items-start gap-3 p-3.5 text-left transition hover:border-brand/50 hover:bg-surface2">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface2 text-lg" aria-hidden="true">{r.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-5">{r.name}</p>
                  <p className="mt-0.5 truncate text-xs text-ink3">{r.topic}</p>
                  <p className="mt-1.5 text-[0.625rem] font-semibold text-brand">
                    {r.messages7d ? `${r.messages7d} message${r.messages7d === 1 ? "" : "s"} this week` : "Quiet room — be the first to check in"}
                  </p>
                </div>
                <ArrowRight size={15} className="mt-1 shrink-0 text-ink3" />
              </button>
            ))}
          </div>

          <Card>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Recent question discussions</h2>
              <Link href="/practice/quiz" className="text-xs font-bold text-brand">Take a quiz →</Link>
            </div>
            {!d.recent.length ? (
              <div className="rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-sm font-semibold">No discussions yet</p>
                <p className="mx-auto mt-0.5 max-w-sm text-xs text-ink3">
                  Discussions open from any question's review screen or from the doubt solver. Ask your first doubt and it will show up here.
                </p>
                <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                  <Link href="/practice/doubt" className="btn-xs btn-primary"><SparklesIcon size={13} /> Ask a doubt</Link>
                  <Link href="/practice/quiz" className="btn-xs btn-outline">Take a quiz</Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {d.recent.map((m) => (
                  <Link
                    key={m.id}
                    href={`/community?questionId=${encodeURIComponent(m.question_id)}`}
                    className="block rounded-xl border border-line p-3 transition hover:bg-surface2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="brand">{m.subject ?? "Question"}</Pill>
                      {m.topic ? <Pill tone="neutral">{m.topic}</Pill> : null}
                      <span className="ml-auto text-[0.625rem] text-ink3">{relative(m.created_at)}</span>
                    </div>
                    {m.stem ? <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{m.stem}</p> : null}
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink2">
                      <b className="text-ink">{m.author}:</b> {m.preview}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 text-[0.625rem] font-bold text-brand">
                      <MessageIcon size={12} /> Open thread
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><TrophyIcon size={19} /></span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold">This week's leaderboard</h2>
                <p className="text-xs text-ink3">Ranked by XP from quizzes, card reviews and focus blocks. No paid boosts.</p>
              </div>
            </div>
            <button type="button" className="btn-sm btn-outline mt-3 w-full" onClick={onBoard}>
              See the top 20 <ArrowRight size={14} />
            </button>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><HeartIcon size={16} /> House rules</h2>
            <ul className="space-y-2">
              {d.rules.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm leading-6 text-ink2">
                  <CheckIcon size={14} className="mt-1 shrink-0 text-good" /> {r}
                </li>
              ))}
            </ul>
            <p className="mt-2.5 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">
              Names are shortened to first name + initial in public spaces. Every message is rate-limited and reportable.
            </p>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Link href="/practice/doubt" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <SparklesIcon size={16} className="shrink-0 text-brand" /> Doubt solver
            </Link>
            <Link href="/planner" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <TargetIcon size={16} className="shrink-0 text-brand" /> Planner
            </Link>
            <Link href="/progress" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <FlameIcon size={16} className="shrink-0 text-brand" /> Progress
            </Link>
            <Link href="/mocks" className="card flex items-center gap-2 p-3 text-xs font-semibold transition hover:bg-surface2">
              <BookIcon size={16} className="shrink-0 text-brand" /> Mock centre
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Rooms --------------------------------- */

function Rooms({ roomId, setRoomId }: { roomId: string | null; setRoomId: (id: string | null) => void }) {
  const hub = useApi<HubPayload>("/api/community?mode=hub");

  if (!roomId) {
    if (hub.loading) return <PageSkeleton />;
    if (hub.error) return <ErrorNote message={hub.error} onRetry={hub.reload} />;
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {(hub.data?.rooms ?? []).map((r) => (
          <button key={r.id} type="button" onClick={() => setRoomId(r.id)} className="card flex items-center gap-3 p-4 text-left transition hover:border-brand/50 hover:bg-surface2">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface2 text-xl" aria-hidden="true">{r.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{r.name}</p>
              <p className="truncate text-xs text-ink3">{r.topic}</p>
              <p className="mt-1 text-[0.625rem] font-semibold text-brand">{r.messages7d ? `${r.messages7d} this week` : "quiet"}</p>
            </div>
            <ArrowRight size={16} className="shrink-0 text-ink3" />
          </button>
        ))}
      </div>
    );
  }

  return <RoomView roomId={roomId} onBack={() => setRoomId(null)} />;
}

function RoomView({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const data = useApi<RoomPayload>(`/api/community?room=${encodeURIComponent(roomId)}`, [roomId]);
  const flash = useFlash();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [data.data?.messages.length]);

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  const send = async () => {
    const body = text.trim();
    if (body.length < 3) {
      setError("Write at least a few words.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await post("/api/community", { room: roomId, body });
      setText("");
      data.reload();
      flash.show("Posted. Check in again tomorrow to keep the streak of accountability.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post that message. Your text is still here.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await del(`/api/community?id=${encodeURIComponent(id)}`);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not remove that message.", "bad");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px] lg:items-start">
      <Card className="flex min-h-[420px] flex-col p-0">
        <div className="flex items-center gap-3 border-b border-line px-3.5 py-3">
          <button type="button" className="rounded-lg p-1.5 text-ink2 hover:bg-surface2" onClick={onBack} aria-label="Back to all rooms">
            <ChevronLeft size={18} />
          </button>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface2 text-lg" aria-hidden="true">{d.room.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-bold leading-tight">{d.room.name}</p>
            <p className="truncate text-xs text-ink3">{d.room.topic}</p>
          </div>
          <Pill tone={d.todayCount ? "good" : "neutral"}>{d.todayCount} today</Pill>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
          {!d.messages.length ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface2 text-ink3"><MessageIcon size={22} /></span>
              <p className="mt-2 text-sm font-bold">The room is quiet</p>
              <p className="mx-auto mt-0.5 max-w-xs text-xs leading-5 text-ink3">
                Post your target for today or one doubt you are stuck on. A specific check-in gets more replies than “hi”.
              </p>
              <button type="button" className="btn-xs btn-outline mt-2.5" onClick={() => setText("Today's target: ")}>
                Start with a target
              </button>
            </div>
          ) : (
            d.messages.map((m) => (
              <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-2xl px-3 py-2", m.mine ? "rounded-br-md bg-brand text-brand-ink" : "rounded-bl-md bg-surface2 text-ink")}>
                  <div className={cn("flex items-center gap-2 text-[0.625rem] font-bold", m.mine ? "text-brand-ink/75" : "text-ink3")}>
                    <span>{m.mine ? "You" : m.author}</span>
                    <span className="font-normal">{relative(m.created_at)}</span>
                    {m.mine ? (
                      <button type="button" onClick={() => remove(m.id)} className="ml-1 opacity-70 hover:opacity-100" aria-label="Delete this message">
                        <TrashIcon size={11} />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-6">{m.body}</p>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-line px-3.5 py-3">
          {error ? <div className="mb-2"><ErrorNote message={error} /></div> : null}
          <div className="flex items-end gap-2">
            <textarea
              className="input min-h-[48px] flex-1 resize-none py-2.5 text-sm leading-6"
              rows={1}
              maxLength={1200}
              placeholder="Share a doubt, a win, or today's target…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (!busy) send();
                }
              }}
              aria-label="Message"
            />
            <button type="button" className="btn-primary shrink-0" onClick={send} disabled={busy || text.trim().length < 3}>
              {busy ? "Posting…" : "Post"}
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.625rem] text-ink3">
            <span>{d.rule}</span>
            <span className="shrink-0 tabular-nums">{text.length}/1200</span>
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <Card>
          <h2 className="mb-1.5 font-display text-base font-bold">Make the room useful</h2>
          <ul className="space-y-2 text-xs leading-5 text-ink2">
            {[
              "Check in with a target, not a greeting: “Today: 30 Polity Qs + 20 cards”.",
              "When you are stuck, paste the exact line you do not understand.",
              "Reply to one person's doubt before posting your own.",
              "No answer-key leaks, no coaching promo links, no personal attacks.",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2"><CheckIcon size={13} className="mt-0.5 shrink-0 text-good" /> {t}</li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-1 font-display text-base font-bold">Rather ask privately?</h2>
          <p className="text-xs leading-5 text-ink3">The doubt solver answers from your own uploaded pages and the study bank — no waiting for a reply.</p>
          <Link href="/practice/doubt" className="btn-sm btn-outline mt-2 w-full"><SparklesIcon size={14} /> Open doubt solver</Link>
        </Card>
        <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
          <WarningIcon size={13} className="mr-1 inline" /> Messages are visible to everyone in the room as soon as you post. Your name is shown as first name + initial.
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Leaderboard ------------------------------ */

function Board() {
  const data = useApi<BoardPayload>("/api/community?mode=leaderboard");

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;
  const top = d.leaderboard[0]?.xp ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Your rank" value={d.me.rank ? `#${d.me.rank}` : "—"} hint={d.me.rank ? `${d.me.aheadOf} ahead of you` : "Take a quiz to appear"} tone="brand" icon={<TrophyIcon size={16} />} />
        <Stat label="Your XP" value={d.me.xp.toLocaleString("en-IN")} hint="all time" icon={<FlameIcon size={16} />} tone="warn" />
        <Stat label="Streak" value={`${d.me.streak}d`} hint="current" icon={<CheckIcon size={16} />} tone="good" />
      </div>

      <Card>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Top students by XP</h2>
            <p className="text-xs text-ink3">{d.scope}</p>
          </div>
          <button type="button" className="btn-xs btn-outline" onClick={data.reload}><RefreshIcon size={12} /> Refresh</button>
        </div>

        {!d.leaderboard.length ? (
          <EmptyState
            icon={<TrophyIcon size={24} />}
            title="Nobody on the board yet"
            body="Submit a quiz, review a few cards or log a focus block to earn XP and take the first spot."
            action={{ label: "Take a quiz", href: "/practice/quiz" }}
            secondary={{ label: "Review cards", href: "/practice/flashcards" }}
          />
        ) : (
          <div className="mt-2 space-y-1.5">
            {d.leaderboard.map((r) => (
              <div
                key={r.rank}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-2.5",
                  r.you ? "border-brand/50 bg-brand-soft" : "border-line",
                )}
              >
                <span className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums",
                  r.rank === 1 ? "bg-accent text-white" : r.rank === 2 ? "bg-ink2 text-bg" : r.rank === 3 ? "bg-warn text-white" : "bg-surface2 text-ink2",
                )}>
                  {r.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {r.name} {r.you ? <span className="ml-1 rounded bg-brand px-1.5 py-0.5 text-[0.5625rem] font-bold text-brand-ink">YOU</span> : null}
                  </p>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-brand/70" style={{ width: `${Math.max(4, (r.xp / top) * 100)}%` }} />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums">{r.xp.toLocaleString("en-IN")} <span className="text-[0.625rem] font-normal text-ink3">XP</span></p>
                  <p className="text-[0.625rem] text-ink3"><FlameIcon size={10} className="mr-0.5 inline text-accent" />{r.streak}d streak</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="mt-3 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">{d.note}</p>
      </Card>

      <Card>
        <h2 className="mb-2 font-display text-base font-bold">How XP works</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ["Correct quiz answer", "+4 XP"],
            ["Card review", "+1 XP"],
            ["Focus block (25 min)", "+5 XP"],
            ["Completing a mock", "+20 XP"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 px-3 py-2 text-sm">
              <span className="text-ink2">{k}</span>
              <span className="font-bold text-brand">{v}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink3">The leaderboard compares XP only. Accuracy, mock scores and percentiles are private to you unless you share your mentor link.</p>
      </Card>
    </div>
  );
}

/* ----------------------------- Question thread ----------------------------- */

function QuestionThread({ questionId }: { questionId: string }) {
  const data = useApi<ThreadPayload>(`/api/community?questionId=${encodeURIComponent(questionId)}`, [questionId]);
  const flash = useFlash();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;
  const d = data.data!;

  const send = async () => {
    const body = text.trim();
    if (body.length < 3) {
      setError("Write at least a few words.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await post("/api/community", { questionId, body });
      setText("");
      data.reload();
      flash.show("Added to the discussion.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post that. Your text is still here.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await del(`/api/community?id=${encodeURIComponent(id)}`);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not remove that message.", "bad");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/community" className="inline-flex items-center gap-1 text-xs font-bold text-brand">
        <ChevronLeft size={14} /> Community
      </Link>

      {d.question ? (
        <Card>
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone="brand">{d.question.subject}</Pill>
            {d.question.topic ? <Pill tone="neutral">{d.question.topic}</Pill> : null}
            {d.question.isPyq ? <span className="badge-pyq">PYQ</span> : <span className="badge-practice">Practice</span>}
            <span className="ml-auto text-[0.625rem] text-ink3">{d.count} message{d.count === 1 ? "" : "s"}</span>
          </div>
          <p className="mt-2 text-sm font-semibold leading-6">{d.question.stem}</p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {d.question.options.map((opt, i) => (
              <div key={i} className="flex items-start gap-2 rounded-lg bg-surface2 px-2.5 py-1.5 text-xs leading-5">
                <span className="font-bold text-ink3">{String.fromCharCode(65 + i)}</span> {opt}
              </div>
            ))}
          </div>
          {d.question.explanation ? (
            <div className="mt-2.5 rounded-lg border border-line px-2.5 py-2">
              <p className="text-[0.625rem] font-bold uppercase tracking-wide text-ink3">Explanation</p>
              <p className="mt-0.5 whitespace-pre-line text-sm leading-6 text-ink2">{d.question.explanation}</p>
            </div>
          ) : null}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <Link href={`/practice/quiz?topic=${encodeURIComponent(d.question.topic)}`} className="btn-xs btn-outline">Practise this topic</Link>
            <Link href="/practice/mistakes" className="btn-xs btn-ghost">Mistake notebook</Link>
          </div>
        </Card>
      ) : (
        <ErrorNote message="That question is no longer in the bank." />
      )}

      <Card>
        <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><MessageIcon size={16} /> Discussion</h2>
        {!d.messages.length ? (
          <div className="rounded-xl border border-dashed border-line p-5 text-center">
            <p className="text-sm font-semibold">No replies yet</p>
            <p className="mx-auto mt-0.5 max-w-sm text-xs leading-5 text-ink3">
              Stuck between two options? Say which two and what you ruled out — specific doubts get specific answers.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {d.messages.map((m) => (
              <div key={m.id} className={cn("rounded-xl border p-3", m.mine ? "border-brand/30 bg-brand-soft/40" : "border-line")}>
                <div className="flex items-center gap-2 text-[0.625rem] font-bold text-ink3">
                  <span className="text-ink2">{m.mine ? "You" : m.author}</span>
                  <span className="font-normal">{relative(m.created_at)}</span>
                  {m.mine ? (
                    <button type="button" onClick={() => remove(m.id)} className="ml-auto rounded p-1 hover:bg-surface2 hover:text-bad" aria-label="Delete this message">
                      <TrashIcon size={12} />
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-ink">{m.body}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 border-t border-line pt-3">
          {error ? <div className="mb-2"><ErrorNote message={error} /></div> : null}
          <textarea
            className="input min-h-[90px] text-sm leading-6"
            placeholder="Share your reasoning or your doubt…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1200}
            aria-label="Your reply"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[0.625rem] text-ink3">Discuss the question, not the person. {text.length}/1200</span>
            <button type="button" className="btn-primary btn-sm shrink-0" onClick={send} disabled={busy || text.trim().length < 3}>
              {busy ? "Posting…" : "Post reply"}
            </button>
          </div>
        </div>
      </Card>

      <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
        <p className="flex items-start gap-2">
          <SearchIcon size={14} className="mt-0.5 shrink-0" />
          Answers here are written by other students. They are not an official key — if something looks wrong, report the question from the review screen.
        </p>
      </div>
    </div>
  );
}
