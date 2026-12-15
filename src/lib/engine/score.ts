/**
 * Marking rules. Mirrors services/java/ScoringService.java so the app behaves
 * identically whether or not the Java engine is running.
 */

export type MarkableQuestion = {
  id: string;
  type: string;
  answer: string;
  options: string[];
  subject: string;
  topic: string;
  difficulty: string;
};

export type GivenAnswer = { chosen: string | null; timeMs: number; marked?: boolean };

export type ScoredAnswer = {
  questionId: string;
  chosen: string | null;
  correct: boolean;
  status: "correct" | "wrong" | "skipped";
  marks: number;
  timeMs: number;
  subject: string;
  topic: string;
  difficulty: string;
  marked: boolean;
};

export type ScoreResult = {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  skipped: number;
  negative: number;
  accuracy: number;
  attempted: number;
  perQuestion: ScoredAnswer[];
  bySubject: Record<string, { total: number; correct: number; wrong: number; skipped: number; accuracy: number }>;
  byTopic: Record<string, { total: number; correct: number; wrong: number; skipped: number; accuracy: number }>;
  byDifficulty: Record<string, { total: number; correct: number; accuracy: number }>;
  avgTimeMs: number;
};

const norm = (s: string) => s.trim().toLowerCase();

export function isAnswerCorrect(q: Pick<MarkableQuestion, "type" | "answer" | "options">, chosen: string | null | undefined): boolean {
  if (chosen == null || chosen === "") return false;
  if (q.type === "short") {
    // Short answers are self-checked / keyword-matched; never negatively marked.
    return norm(chosen).length > 0 && norm(chosen) === norm(q.answer);
  }
  return norm(chosen) === norm(q.answer);
}

export function markAttempt(
  questions: MarkableQuestion[],
  answers: Record<string, GivenAnswer>,
  opts: { negative: number; maxMarks?: number; shortNoNegative?: boolean },
): ScoreResult {
  const perQuestion: ScoredAnswer[] = questions.map((q) => {
    const given = answers[q.id] ?? { chosen: null, timeMs: 0 };
    const chosen = given.chosen ?? null;
    const skipped = chosen === null || chosen === "";
    const correct = !skipped && isAnswerCorrect(q, chosen);
    const objective = q.type !== "short";
    const marks = skipped
      ? 0
      : correct
        ? 1
        : objective || opts.shortNoNegative === false
          ? -opts.negative
          : 0;
    return {
      questionId: q.id,
      chosen,
      correct,
      status: skipped ? "skipped" : correct ? "correct" : "wrong",
      marks,
      timeMs: given.timeMs ?? 0,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
      marked: Boolean(given.marked),
    };
  });

  const bySubject: ScoreResult["bySubject"] = {};
  const byTopic: ScoreResult["byTopic"] = {};
  const byDifficulty: ScoreResult["byDifficulty"] = {};

  for (const a of perQuestion) {
    const s = (bySubject[a.subject] ??= { total: 0, correct: 0, wrong: 0, skipped: 0, accuracy: 0 });
    s.total++;
    if (a.status === "correct") s.correct++;
    else if (a.status === "wrong") s.wrong++;
    else s.skipped++;
    s.accuracy = s.total ? round2((s.correct / s.total) * 100) : 0;

    const t = (byTopic[a.topic] ??= { total: 0, correct: 0, wrong: 0, skipped: 0, accuracy: 0 });
    t.total++;
    if (a.status === "correct") t.correct++;
    else if (a.status === "wrong") t.wrong++;
    else t.skipped++;
    t.accuracy = t.total ? round2((t.correct / t.total) * 100) : 0;

    const d = (byDifficulty[a.difficulty] ??= { total: 0, correct: 0, accuracy: 0 });
    d.total++;
    if (a.status === "correct") d.correct++;
    d.accuracy = d.total ? round2((d.correct / d.total) * 100) : 0;
  }

  const correct = perQuestion.filter((a) => a.status === "correct").length;
  const wrong = perQuestion.filter((a) => a.status === "wrong").length;
  const skipped = perQuestion.filter((a) => a.status === "skipped").length;
  const raw = perQuestion.reduce((sum, a) => sum + a.marks, 0);
  const score = Math.round(raw * 100) / 100;
  const negative = Math.round(perQuestion.filter((a) => a.marks < 0).reduce((s, a) => s - a.marks, 0) * 100) / 100;
  const attempted = correct + wrong;
  const avgTimeMs = attempted ? Math.round(perQuestion.reduce((s, a) => s + a.timeMs, 0) / perQuestion.length) : 0;

  return {
    score,
    maxScore: opts.maxMarks ?? questions.length,
    correct,
    wrong,
    skipped,
    negative,
    accuracy: attempted ? round2((correct / attempted) * 100) : 0,
    attempted,
    perQuestion,
    bySubject,
    byTopic,
    byDifficulty,
    avgTimeMs,
  };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Rank + percentile among a set of scores. Honest when the cohort is tiny. */
export function rankAndPercentile(scores: number[], mine: number): { rank: number; total: number; percentile: number | null; note: string } {
  const total = scores.length;
  const better = scores.filter((s) => s > mine).length;
  const rank = better + 1;
  if (total < 5) {
    return { rank, total, percentile: null, note: "Not enough attempts yet for a percentile. It appears after 5 attempts by any student." };
  }
  const below = scores.filter((s) => s < mine).length;
  return {
    rank,
    total,
    percentile: round2((below / total) * 100),
    note: "Percentile among attempts recorded on this device/app database.",
  };
}

/** Weighted accuracy used by the scheduler and weak-topic detector. */
export function exponentialAccuracy(previous: number, sampleAccuracy: number, alpha = 0.35) {
  if (!Number.isFinite(previous) || previous < 0) return sampleAccuracy;
  return round2(previous * (1 - alpha) + sampleAccuracy * alpha);
}

export function predictedScore(accuracy: number, totalQuestions: number, negative: number, skipRate = 0.12) {
  const attempted = totalQuestions * (1 - skipRate);
  const correct = attempted * (accuracy / 100);
  const wrong = attempted - correct;
  return Math.max(0, round2(correct - wrong * negative));
}
