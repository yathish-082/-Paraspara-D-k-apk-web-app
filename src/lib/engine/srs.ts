/**
 * SM-2 spaced repetition, adapted for short daily queues.
 * Ratings: 0 = Again, 1 = Hard, 2 = Good, 3 = Easy (the four buttons in the UI).
 * Pure functions so they can be unit-tested and reused by the Swift client.
 */

export type SrsCard = {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  due: string;
  state: "new" | "learning" | "review" | "relearning";
};

export type SrsUpdate = SrsCard & { leech: boolean };

const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const LEECH_THRESHOLD = 8;

export function newCard(now: Date = new Date()): SrsCard {
  return { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, due: now.toISOString(), state: "new" };
}

export function reviewCard(card: SrsCard, rating: 0 | 1 | 2 | 3, now: Date = new Date()): SrsUpdate {
  let { ease, intervalDays, reps, lapses } = card;
  let state: SrsCard["state"] = card.state;

  if (rating === 0) {
    lapses += 1;
    reps = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
    intervalDays = 0;
    state = "relearning";
  } else {
    if (rating === 1) {
      ease = Math.max(MIN_EASE, ease - 0.15);
      intervalDays = reps === 0 ? 1 : Math.max(1, intervalDays * 1.2);
    } else if (rating === 2) {
      if (reps === 0) intervalDays = 1;
      else if (reps === 1) intervalDays = 3;
      else intervalDays = Math.max(2, intervalDays * ease);
    } else {
      ease = Math.min(MAX_EASE, ease + 0.15);
      if (reps === 0) intervalDays = 3;
      else if (reps === 1) intervalDays = 6;
      else intervalDays = Math.max(3, intervalDays * ease * 1.25);
    }
    reps += 1;
    state = "review";
  }

  intervalDays = Math.round(intervalDays * 10) / 10;
  const due = new Date(now);
  if (rating === 0) {
    due.setMinutes(due.getMinutes() + 10); // relearn in this session
  } else {
    due.setDate(due.getDate() + Math.max(1, Math.round(intervalDays)));
  }

  return {
    ease: Math.round(ease * 100) / 100,
    intervalDays,
    reps,
    lapses,
    due: due.toISOString(),
    state,
    leech: lapses >= LEECH_THRESHOLD,
  };
}

/** Human label for the next interval — shown under each rating button. */
export function nextIntervalLabel(card: SrsCard, rating: 0 | 1 | 2 | 3): string {
  const next = reviewCard(card, rating).intervalDays;
  if (rating === 0) return "10 min";
  if (next < 1) return "1 day";
  if (next === 1) return "1 day";
  if (next < 30) return `${Math.round(next)} days`;
  if (next < 365) return `${Math.round(next / 30)} mo`;
  return `${(next / 365).toFixed(1)} yr`;
}

export function isDue(card: { due: string }, now: Date = new Date()): boolean {
  return new Date(card.due).getTime() <= now.getTime();
}

export function retentionEstimate(card: SrsCard, now: Date = new Date()): number {
  if (!card.intervalDays) return 0;
  const elapsed = (now.getTime() - new Date(card.due).getTime()) / 86400000 + card.intervalDays;
  return Math.exp(-elapsed / (card.intervalDays * 2.2));
}
