import { describe, expect, it } from "vitest";
import {
  exponentialAccuracy, isAnswerCorrect, markAttempt, predictedScore, rankAndPercentile, round2,
} from "../score";
import { isDue, newCard, nextIntervalLabel, retentionEstimate, reviewCard } from "../srs";
import { generateQuiz, isCorrect, verifyQuestion, type GenQuestion } from "../quiz";
import { buildPlan, daysBetween } from "../plan";
import { evaluateAnswer } from "../writing";

const q = (id: string, answer: string, extra: Partial<{ type: string; subject: string; topic: string; difficulty: string }> = {}) => ({
  id,
  type: extra.type ?? "mcq",
  answer,
  options: ["A", "B", "C", "D"],
  subject: extra.subject ?? "Polity",
  topic: extra.topic ?? "Rights",
  difficulty: extra.difficulty ?? "medium",
});

describe("markAttempt", () => {
  it("applies negative marking, skips, and counts accuracy on attempted only", () => {
    const result = markAttempt(
      [q("1", "0"), q("2", "1"), q("3", "2")],
      {
        "1": { chosen: "0", timeMs: 1000 },
        "2": { chosen: "0", timeMs: 2000 },
        // 3 skipped
      },
      { negative: 0.33 },
    );

    expect(result.correct).toBe(1);
    expect(result.wrong).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.attempted).toBe(2);
    expect(result.score).toBeCloseTo(0.67, 2);
    expect(result.negative).toBeCloseTo(0.33, 2);
    expect(result.accuracy).toBe(50);
    expect(result.bySubject.Polity.total).toBe(3);
  });

  it("never negatively marks short answers unless explicitly asked", () => {
    const result = markAttempt(
      [q("s", "photosynthesis", { type: "short" })],
      { s: { chosen: "respiration", timeMs: 500 } },
      { negative: 0.33 },
    );
    expect(result.wrong).toBe(1);
    expect(result.score).toBe(0);
  });

  it("ignores empty selections as skipped", () => {
    const result = markAttempt([q("1", "0")], { "1": { chosen: "", timeMs: 10 } }, { negative: 0.33 });
    expect(result.skipped).toBe(1);
    expect(result.score).toBe(0);
  });

  it("respects a custom max score", () => {
    const result = markAttempt([q("1", "0")], { "1": { chosen: "0", timeMs: 10 } }, { negative: 0.33, maxMarks: 2 });
    expect(result.score).toBe(1);
    expect(result.maxScore).toBe(2);
  });
});

describe("isAnswerCorrect", () => {
  it("compares trimmed, case-insensitive values", () => {
    expect(isAnswerCorrect({ type: "mcq", answer: "2", options: [] }, " 2 ")).toBe(true);
    expect(isAnswerCorrect({ type: "mcq", answer: "2", options: [] }, "3")).toBe(false);
    expect(isAnswerCorrect({ type: "mcq", answer: "2", options: [] }, null)).toBe(false);
  });
});

describe("rankAndPercentile", () => {
  it("hides percentile below five attempts", () => {
    const r = rankAndPercentile([10, 20, 30], 20);
    expect(r.rank).toBe(2);
    expect(r.percentile).toBeNull();
  });

  it("computes a percentile once the cohort is big enough", () => {
    const r = rankAndPercentile([10, 20, 30, 40, 50], 30);
    expect(r.rank).toBe(3);
    expect(r.total).toBe(5);
    expect(r.percentile).toBe(40);
  });
});

describe("predictedScore", () => {
  it("subtracts negative marks for wrong answers", () => {
    const score = predictedScore(50, 100, 0.33, 0.12);
    // 88 attempted, 44 correct, 44 wrong
    expect(score).toBeCloseTo(44 - 44 * 0.33, 1);
  });
});

describe("exponentialAccuracy", () => {
  it("seeds on the first sample and then blends", () => {
    expect(exponentialAccuracy(-1, 70)).toBe(70);
    expect(exponentialAccuracy(70, 30, 0.5)).toBe(50);
  });
});

describe("SM-2 scheduling", () => {
  it("starts a new card at ease 2.5 and due now", () => {
    const c = newCard(new Date("2026-01-01T00:00:00Z"));
    expect(c.ease).toBe(2.5);
    expect(c.reps).toBe(0);
    expect(c.state).toBe("new");
  });

  it("again drops ease, resets reps and relearns in ten minutes", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const next = reviewCard({ ...newCard(now), ease: 2.5, reps: 4, intervalDays: 10, state: "review" }, 0, now);
    expect(next.state).toBe("relearning");
    expect(next.reps).toBe(0);
    expect(next.lapses).toBe(1);
    expect(next.ease).toBe(2.3);
    expect(new Date(next.due).getTime() - now.getTime()).toBe(10 * 60 * 1000);
  });

  it("good walks 1 day then 3 days", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const c = newCard(now);
    const first = reviewCard(c, 2, now);
    expect(first.intervalDays).toBe(1);
    const second = reviewCard({ ...first, reps: 1 }, 2, now);
    expect(second.intervalDays).toBe(3);
  });

  it("easy grows the interval faster and raises ease", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const next = reviewCard({ ...newCard(now), reps: 2, intervalDays: 10, ease: 2.5, state: "review" }, 3, now);
    expect(next.ease).toBe(2.65);
    expect(next.intervalDays).toBeGreaterThan(30);
  });

  it("flags a leech after eight lapses", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    let card = { ...newCard(now), lapses: 7, leech: false };
    for (let i = 0; i < 1; i++) card = reviewCard(card, 0, now);
    expect(card.leech).toBe(true);
  });

  it("labels the next interval in human units", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(nextIntervalLabel(newCard(now), 0)).toBe("10 min");
    expect(nextIntervalLabel({ ...newCard(now), reps: 2, intervalDays: 60, state: "review" }, 2)).toMatch(/mo/);
  });

  it("detects due cards and estimates retention", () => {
    const card = { ...newCard(new Date("2020-01-01T00:00:00Z")), intervalDays: 5, due: "2026-01-01T00:00:00Z" };
    expect(isDue(card, new Date("2026-01-02T00:00:00Z"))).toBe(true);
    const retention = retentionEstimate(card, new Date("2026-01-02T00:00:00Z"));
    expect(retention).toBeGreaterThan(0);
    expect(retention).toBeLessThanOrEqual(1);
  });
});

describe("quiz generation and verification", () => {
  const source =
    "The Reserve Bank of India Act was enacted in 1934. The Reserve Bank of India began operations in 1935. " +
    "The Monetary Policy Committee sets the repo rate to target consumer price index inflation at four per cent. " +
    "The Monetary Policy Committee has six members. Inflation targeting was adopted in 2016 under a flexible framework.";

  it("returns only verified questions and never invents an option key", () => {
    const result = generateQuiz(source, {
      subject: "Economy",
      topic: "RBI",
      count: 6,
      types: ["mcq", "truefalse", "fill", "short"],
      seed: "test-42",
    });
    expect(result.questions.length).toBeGreaterThan(0);
    for (const item of result.questions) {
      if (item.type !== "short") {
        const key = String(item.answer);
        const index = Number(key);
        const keyIsValid =
          (Number.isInteger(index) && index >= 0 && index < item.options.length) || item.options.includes(key);
        expect(keyIsValid).toBe(true);
      }
      expect(verifyQuestion(item, source)).toBe(true);
    }
  });

  it("rejects an answer that is out of range in verifyQuestion", () => {
    const bad: GenQuestion = {
      type: "mcq",
      stem: "Which of the following is correct?",
      options: ["one", "two", "three", "four"],
      answer: "7",
      explanation: "n/a",
      sourceRef: "p.1",
      difficulty: "easy",
      subject: "Economy",
      topic: "RBI",
      needsReview: false,
      tags: [],
    };
    expect(verifyQuestion(bad, source)).toBe(false);
  });

  it("marks answers correctly through isCorrect", () => {
    expect(isCorrect({ type: "mcq", answer: "1", options: ["a", "b"] }, "1")).toBe(true);
    expect(isCorrect({ type: "mcq", answer: "1", options: ["a", "b"] }, "0")).toBe(false);
  });
});

describe("buildPlan", () => {
  it("spreads syllabus topics across days and respects the daily budget", () => {
    const plan = buildPlan({
      startDate: "2026-01-01",
      examDate: "2026-02-01",
      hoursPerDay: 2,
      examName: "UPSC CSE",
      nodes: [
        { subject: "Polity", topic: "Fundamental Rights", weight: 5, mastery: 30 },
        { subject: "Polity", topic: "Federalism", weight: 4, mastery: 60 },
        { subject: "Economy", topic: "Inflation", weight: 5, mastery: 20 },
        { subject: "History", topic: "Freedom struggle", weight: 3, mastery: 80 },
      ],
      weak: ["Polity::Fundamental Rights"],
    });
    expect(plan.items.length).toBeGreaterThan(0);
    expect(plan.days).toBe(31);
    expect(plan.totalMinutes).toBeGreaterThan(0);
    const byDay = plan.items.reduce<Record<string, number>>((acc, i) => {
      acc[i.date] = (acc[i.date] ?? 0) + i.minutes;
      return acc;
    }, {});
    for (const minutes of Object.values(byDay)) expect(minutes).toBeLessThanOrEqual(2 * 60 + 30);
  });

  it("counts days between ISO dates", () => {
    expect(daysBetween("2026-01-01", "2026-01-31")).toBe(30);
    expect(daysBetween("2026-01-31", "2026-01-01")).toBe(0);
  });
});

describe("answer-writing rubric", () => {
  it("scores a short answer lower than a structured answer", () => {
    const weak = evaluateAnswer("Article 32 is important because it gives writs.", { limitWords: 150, directive: "critically examine" });
    const strong = evaluateAnswer(
      [
        "Introduction: Article 32 is the right to constitutional remedies and was called the heart and soul of the Constitution by Dr Ambedkar.",
        "Body: However, its reach has limits. The Supreme Court can issue habeas corpus and mandamus, while Article 226 widens High Court powers. For example, public interest litigation changed access for the poor.",
        "Way forward: The conclusion should therefore protect the remedy while improving enforcement, because a right without a remedy is fragile.",
      ].join("\n\n"),
      { limitWords: 120, directive: "critically examine", expectedKeywords: ["article 32", "writ", "ambedkar"] },
    );
    expect(strong.overall).toBeGreaterThan(weak.overall);
    expect(strong.criteria.length).toBe(5);
    expect(strong.fixes.length).toBeLessThanOrEqual(4);
    expect(round2(strong.overall)).toBe(strong.overall);
  });
});
