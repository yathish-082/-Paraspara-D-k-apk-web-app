"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, Field, PageSkeleton, Pill, Sheet, useFlash } from "@/components/ui";
import { ArrowRight, CardsIcon, CheckIcon, PlusIcon, RefreshIcon, SparklesIcon, VolumeIcon, WarningIcon, XIcon } from "@/components/icons";
import { ApiError, post, relative, useApi, cn } from "@/lib/client";

type FlashCard = {
  id: string;
  front: string;
  back: string;
  type: string;
  tags: string[];
  due: string;
  reps: number;
  lapses: number;
  leech: number;
  state: string;
  source_ref: string | null;
  nextLabels: string[];
};

type Payload = {
  cards: FlashCard[];
  stats: { due: number; total: number; new: number; leeches: number; learning: number; reviewedToday: number };
  mode: string;
};

type Mode = "due" | "leeches" | "all";

export default function FlashcardsPage() {
  return (
    <AppShell title="Flashcards">
      <Flashcards />
    </AppShell>
  );
}

const RATINGS = [
  { r: 0, label: "Again", tone: "bg-bad text-white", hint: "forgot it" },
  { r: 1, label: "Hard", tone: "bg-warn text-white", hint: "slow recall" },
  { r: 2, label: "Good", tone: "bg-brand text-brand-ink", hint: "recalled" },
  { r: 3, label: "Easy", tone: "bg-good text-white", hint: "too easy" },
];

function Flashcards() {
  const [mode, setMode] = useState<Mode>("due");
  const data = useApi<Payload>(`/api/flashcards?mode=${mode}&limit=30`);
  const flash = useFlash();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [correctish, setCorrectish] = useState(0);
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const startedAt = useRef(Date.now());
  const [tick, setTick] = useState(0);

  const cards = data.data?.cards ?? [];
  const card = cards[index];
  const stats = data.data?.stats;

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
    setReviewed(0);
    setCorrectish(0);
    setSessionDone(false);
    startedAt.current = Date.now();
  }, [mode, data.data?.cards.length]);

  const rate = useCallback(
    async (rating: number) => {
      if (!card || busy) return;
      setBusy(true);
      try {
        await post("/api/flashcards", {
          action: "review",
          cardId: card.id,
          rating,
          elapsedMs: Date.now() - startedAt.current,
        });
        setReviewed((n) => n + 1);
        if (rating >= 2) setCorrectish((n) => n + 1);
        setFlipped(false);
        startedAt.current = Date.now();
        if (index + 1 >= cards.length) {
          setSessionDone(true);
        } else {
          setIndex((i) => i + 1);
        }
        data.reload();
        setTick((t) => t + 1);
      } catch (err) {
        flash.show(err instanceof ApiError ? err.message : "Could not save that review.", "bad");
      } finally {
        setBusy(false);
      }
    },
    [card, busy, index, cards.length, data, flash],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!card) return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
      if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void rate(Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, rate]);

  if (data.loading) return <PageSkeleton />;
  if (data.error) return <ErrorNote message={data.error} onRetry={data.reload} />;

  const speak = () => {
    if (!card || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const utter = new SpeechSynthesisUtterance(`${card.front}. ${card.back}`);
    utter.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/practice" className="mb-1 inline-block text-xs font-bold text-brand">← Practice</Link>
          <h1 className="font-display text-2xl font-bold tracking-tight">Flashcards</h1>
          <p className="mt-0.5 text-sm text-ink2">
            {stats ? `${stats.due} due · ${stats.new} new · ${stats.leeches} leeches` : "Spaced repetition"}
          </p>
        </div>
        <button type="button" className="btn-sm btn-outline" onClick={() => setAddOpen(true)}>
          <PlusIcon size={16} /> New card
        </button>
      </div>

      <div className="tabbar">
        {([
          ["due", `Due${stats ? ` (${stats.due})` : ""}`],
          ["leeches", `Leeches${stats ? ` (${stats.leeches})` : ""}`],
          ["all", "All cards"],
        ] as [Mode, string][]).map(([id, label]) => (
          <button key={id} type="button" className={cn("tab flex-1", mode === id && "tab-active")} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      {!cards.length ? (
        mode === "leeches" ? (
          <EmptyState
            icon={<CheckIcon size={24} />}
            title="No leeches"
            body="A card becomes a leech after repeated lapses. None right now — that is a good sign."
            action={{ label: "Back to due cards", onClick: () => setMode("due") }}
          />
        ) : mode === "all" ? (
          <EmptyState
            icon={<CardsIcon size={24} />}
            title="No cards in the deck"
            body="Upload a chapter and Paraspara Dīkṣā builds cards from the sentences that carry facts, or add your own in ten seconds."
            action={{ label: "Add a card", onClick: () => setAddOpen(true) }}
            secondary={{ label: "Upload a chapter", href: "/library" }}
          />
        ) : (
          <EmptyState
            icon={<CheckIcon size={24} />}
            title="Nothing due right now"
            body="The queue is clear. Come back when the next card is due, or review everything once to strengthen the schedule."
            action={{ label: "Browse all cards", onClick: () => setMode("all") }}
            secondary={{ label: "Build more cards", href: "/library" }}
          />
        )
      ) : sessionDone ? (
        <Card className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-good-soft text-good">
            <CheckIcon size={28} />
          </div>
          <h2 className="mt-3 font-display text-xl font-bold">Session complete</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink2">
            {reviewed} card{reviewed === 1 ? "" : "s"} reviewed · {correctish} recalled without a lapse. That is a real
            study session, not a streak gimmick.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setSessionDone(false);
                setIndex(0);
                data.reload();
              }}
            >
              <RefreshIcon size={16} /> Check the queue again
            </button>
            <Link href="/practice/quiz" className="btn-outline">Take a quiz</Link>
            <Link href="/home" className="btn-ghost">Home</Link>
          </div>
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink3">
            <span>Card {index + 1} of {cards.length}</span>
            <span>{reviewed} reviewed this session</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface2" aria-hidden="true">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((index + (flipped ? 0.5 : 0)) / cards.length) * 100}%` }} />
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className={cn(
              "card flex min-h-[260px] w-full flex-col justify-center p-6 text-left transition sm:min-h-[300px]",
              flipped && "border-brand/50",
            )}
            aria-label={flipped ? "Show the question side" : "Show the answer side"}
          >
            <div className="mb-3 flex items-center gap-1.5">
              <Pill tone={card.leech ? "bad" : "neutral"}>{card.leech ? "Leech — rewrite this card" : card.type}</Pill>
              {card.reps === 0 ? <Pill tone="brand">New</Pill> : <span className="text-[0.6875rem] font-semibold text-ink3">{card.reps} reviews</span>}
              <button
                type="button"
                className="ml-auto rounded-lg p-1.5 text-ink3 hover:bg-surface2"
                onClick={(e) => { e.stopPropagation(); speak(); }}
                aria-label="Read the card aloud"
              >
                <VolumeIcon size={17} />
              </button>
            </div>
            {!flipped ? (
              <>
                <p className="font-display text-[1.3rem] font-bold leading-8">{card.front}</p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink3">Tap to reveal · Space</p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-ink3">{card.front}</p>
                <p className="mt-2 whitespace-pre-line text-[1.0625rem] leading-7">{card.back}</p>
                {card.source_ref ? <p className="mt-3 text-[0.6875rem] font-semibold text-brand">{card.source_ref}</p> : null}
              </>
            )}
          </button>

          {flipped ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RATINGS.map((r) => (
                <button
                  key={r.r}
                  type="button"
                  disabled={busy}
                  onClick={() => rate(r.r)}
                  className={cn("flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-sm font-bold transition active:scale-[.98] disabled:opacity-60", r.tone)}
                  aria-label={`${r.label}: next review ${card.nextLabels[r.r]}`}
                >
                  <span>{r.label}</span>
                  <span className="text-[0.625rem] font-semibold opacity-85">{card.nextLabels[r.r]}</span>
                  <span className="text-[0.625rem] font-medium opacity-70">{r.hint} · {r.r + 1}</span>
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="btn-primary w-full" onClick={() => setFlipped(true)}>
              Show answer
            </button>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink3">
            <span>{card.nextLabels[0] ? `If you forget: back in ${card.nextLabels[0]}` : ""}</span>
            <button type="button" className="font-semibold text-ink2 underline underline-offset-2" onClick={() => { setIndex((i) => (i + 1) % cards.length); setFlipped(false); }}>
              Skip this card
            </button>
          </div>

          <p className="rounded-xl bg-surface2 px-3 py-2.5 text-center text-[0.6875rem] text-ink3">
            Cards are ordered hardest-first. A card you keep failing is flagged as a leech so you can rewrite it instead of grinding.
          </p>
        </>
      )}

      <AddCardSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onDone={() => {
          setAddOpen(false);
          flash.show("Card added. It is due immediately.");
          data.reload();
        }}
      />
    </div>
  );
}

function AddCardSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New flashcard"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !front.trim() || !back.trim()}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await post("/api/flashcards", { action: "create", front, back, type: "basic", tags: ["manual"] });
                setFront("");
                setBack("");
                onDone();
              } catch (err) {
                setError(err instanceof ApiError ? err.message : "Could not save the card.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Add card"}
          </button>
        </>
      }
    >
      {error ? <ErrorNote message={error} /> : null}
      <Field label="Front — the prompt" hint="One idea per card. A question or a cloze deletion works best." htmlFor="card-front">
        <textarea id="card-front" className="input min-h-[80px]" value={front} onChange={(e) => setFront(e.target.value)} placeholder="Article 32 is called the ___ of the Constitution." />
      </Field>
      <Field label="Back — the answer" htmlFor="card-back">
        <textarea id="card-back" className="input min-h-[100px]" value={back} onChange={(e) => setBack(e.target.value)} placeholder="heart and soul — Dr B. R. Ambedkar" />
      </Field>
      <p className="flex items-start gap-2 rounded-lg bg-surface2 p-2.5 text-xs text-ink3">
        <SparklesIcon size={14} className="mt-0.5 shrink-0" /> Good cards are atomic. If the back has three ideas, split it into three cards.
      </p>
    </Sheet>
  );
}
