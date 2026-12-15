/** Topic mastery, weak-topic detection and the "Fix it" plan inputs. */
import { exponentialAccuracy, round2 } from "./score";

export type MasteryRow = {
  subject: string;
  topic: string;
  attempts: number;
  correct: number;
  accuracy: number;
  avg_time_ms?: number;
  last_seen?: string | null;
};

export type WeakTopic = {
  subject: string;
  topic: string;
  accuracy: number;
  attempts: number;
  severity: "critical" | "watch" | "ok";
  reason: string;
};

export function classifyMastery(accuracy: number, attempts: number): WeakTopic["severity"] {
  if (attempts < 3) return "watch";
  if (accuracy < 45) return "critical";
  if (accuracy < 60) return "watch";
  return "ok";
}

export function weakTopics(rows: MasteryRow[], limit = 6): WeakTopic[] {
  return rows
    .filter((r) => r.attempts >= 2)
    .map((r) => {
      const severity = classifyMastery(r.accuracy, r.attempts);
      const reason =
        severity === "critical"
          ? `Accuracy ${Math.round(r.accuracy)}% over ${r.attempts} questions — basics need a rebuild.`
          : severity === "watch"
            ? `Accuracy ${Math.round(r.accuracy)}% over ${r.attempts} questions — close to the line.`
            : `Accuracy ${Math.round(r.accuracy)}% — holding steady.`;
      return { subject: r.subject, topic: r.topic, accuracy: round2(r.accuracy), attempts: r.attempts, severity, reason };
    })
    .filter((r) => r.severity !== "ok")
    .sort((a, b) => {
      const rank = { critical: 0, watch: 1, ok: 2 } as const;
      return rank[a.severity] - rank[b.severity] || a.accuracy - b.accuracy;
    })
    .slice(0, limit);
}

export function masteryFromAnswers(
  existing: MasteryRow | undefined,
  answers: { correct: boolean; timeMs: number }[],
): MasteryRow {
  const total = answers.length;
  const correct = answers.filter((a) => a.correct).length;
  const sample = total ? (correct / total) * 100 : 0;
  const attempts = (existing?.attempts ?? 0) + total;
  const correctTotal = (existing?.correct ?? 0) + correct;
  const accuracy = existing && existing.attempts > 0 ? exponentialAccuracy(existing.accuracy, sample, 0.32) : round2(sample);
  const timed = answers.filter((a) => a.timeMs > 0);
  const avgTime = timed.length ? Math.round(timed.reduce((s, a) => s + a.timeMs, 0) / timed.length) : existing?.avg_time_ms ?? 0;
  return {
    subject: existing?.subject ?? "",
    topic: existing?.topic ?? "",
    attempts,
    correct: correctTotal,
    accuracy,
    avg_time_ms: avgTime,
    last_seen: new Date().toISOString(),
  };
}

export function masteryLabel(accuracy: number, attempts: number): string {
  if (attempts < 3) return "Calibrating";
  if (accuracy >= 80) return "Strong";
  if (accuracy >= 60) return "On track";
  if (accuracy >= 45) return "Shaky";
  return "Weak";
}

export function studyPriority(node: { weight: number; mastery: number; weak?: boolean }) {
  return round2(node.weight * (node.weak ? 1.85 : 1) * (1 + (100 - Math.min(100, node.mastery)) / 110));
}
