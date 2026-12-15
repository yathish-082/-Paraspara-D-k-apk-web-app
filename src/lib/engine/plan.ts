/**
 * Adaptive study scheduler.
 *
 * Inputs: exam date, hours/day, syllabus with weights and current mastery.
 * Output: a day-by-day plan mixing study, revision and tests, plus a re-plan
 * function that absorbs missed days and low scores instead of guilt-tripping.
 */
const today = () => new Date().toISOString().slice(0, 10);
const addDaysDate = (dateStr: string, days: number) => {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type SyllabusNode = { subject: string; topic: string; weight: number; mastery: number };
export type PlannedItem = {
  date: string;
  slot: string;
  kind: "study" | "revision" | "test" | "flashcards";
  title: string;
  subject: string | null;
  topic: string | null;
  minutes: number;
  orderIdx: number;
  refId?: string | null;
};

export type PlanInput = {
  startDate: string;
  examDate: string;
  hoursPerDay: number;
  nodes: SyllabusNode[];
  weak?: string[]; // "subject::topic"
  examName?: string;
};

export type PlanResult = {
  items: PlannedItem[];
  days: number;
  totalMinutes: number;
  firstPassDays: number;
  notes: string[];
};

const DAY_MS = 86400000;
export function daysBetween(a: string, b: string): number {
  const da = new Date(a + "T00:00:00Z").getTime();
  const dbb = new Date(b + "T00:00:00Z").getTime();
  return Math.max(0, Math.round((dbb - da) / DAY_MS));
}

export function buildPlan(input: PlanInput): PlanResult {
  const start = input.startDate || today();
  const days = Math.max(1, Math.min(400, daysBetween(start, input.examDate)));
  const weak = new Set(input.weak ?? []);
  const notes: string[] = [];

  if (days <= 1) notes.push("Exam is within a day — the plan is a last-minute revision sprint.");
  if (days > 120) notes.push("Long runway detected: the first pass covers the syllabus once, then switches to a revision + test cycle.");

  // Priority: heavy, weak topics first; mastered topics move to revision.
  const queue = [...input.nodes]
    .filter((n) => n.topic)
    .map((n) => {
      const weakBoost = weak.has(`${n.subject}::${n.topic}`) ? 1.85 : 1;
      const masteryDrag = 1 + (100 - Math.min(100, Math.max(0, n.mastery))) / 110;
      return { ...n, priority: n.weight * weakBoost * masteryDrag };
    })
    .sort((a, b) => b.priority - a.priority);

  if (!queue.length) notes.push("No syllabus topics found. Pick an exam or add topics to build a plan.");

  const dailyBudget = Math.max(45, Math.round(input.hoursPerDay * 60));
  const items: PlannedItem[] = [];
  const revisionPool: SyllabusNode[] = [];
  let qi = 0;
  const lastDay = Math.max(0, days - 1);
  const finalWeek = Math.max(0, days - 7);

  for (let d = 0; d < days; d++) {
    const date = addDaysDate(start, d);
    let budget = dailyBudget;
    let order = 0;
    const push = (item: Omit<PlannedItem, "date" | "orderIdx">) => {
      const minutes = Math.min(item.minutes, budget);
      if (minutes < 10) return;
      budget -= minutes;
      items.push({ ...item, minutes, date, orderIdx: order++ });
    };

    const sprint = d >= finalWeek;
    const revisionDay = !sprint && d % 4 === 3;

    if (sprint) {
      push({ slot: "Morning", kind: "revision", title: "One-page revision: high-yield topics", subject: null, topic: null, minutes: 30 });
      if (queue.length) {
        const node = queue[(d * 3) % queue.length];
        push({ slot: "Midday", kind: "study", title: `Last-week checklist: ${node.topic}`, subject: node.subject, topic: node.topic, minutes: Math.round(dailyBudget * 0.3) });
      }
      if (d % 2 === 0 || days - d <= 3) {
        push({ slot: "Evening", kind: "test", title: d === lastDay - 1 ? "Full-length mock test" : "Sectional test — timed", subject: null, topic: null, minutes: Math.min(120, Math.round(dailyBudget * 0.45)) });
      }
      push({ slot: "Night", kind: "flashcards", title: "Flashcards: due + leeches", subject: null, topic: null, minutes: 15 });
      continue;
    }

    // 1. New topic (the main block).
    if (qi < queue.length && !revisionDay) {
      const node = queue[qi++];
      revisionPool.push(node);
      const minutes = Math.round(dailyBudget * 0.5);
      push({ slot: "Morning", kind: "study", title: `Study: ${node.topic}`, subject: node.subject, topic: node.topic, minutes });
      push({ slot: "Midday", kind: "study", title: `Practice set: ${node.topic}`, subject: node.subject, topic: node.topic, minutes: Math.round(dailyBudget * 0.22) });
    } else if (revisionPool.length) {
      // 2. Revision day — revisit the two weakest covered topics.
      const picks = [...revisionPool].sort((a, b) => a.mastery - b.mastery).slice(0, 2);
      for (const node of picks) {
        push({ slot: "Morning", kind: "revision", title: `Revise: ${node.topic}`, subject: node.subject, topic: node.topic, minutes: Math.round(dailyBudget * 0.28) });
      }
    }

    // 3. Spaced revision of the oldest covered topic.
    if (revisionPool.length >= 3) {
      const old = revisionPool[Math.max(0, revisionPool.length - 4)];
      push({ slot: "Evening", kind: "revision", title: `Spaced revision: ${old.topic}`, subject: old.subject, topic: old.topic, minutes: Math.round(dailyBudget * 0.12) });
    }

    // 4. Flashcards every day.
    push({ slot: "Night", kind: "flashcards", title: "Flashcards: due cards", subject: null, topic: null, minutes: 10 });

    // 5. Test every third day, or when the queue is exhausted.
    if (d % 3 === 2 || (qi >= queue.length && d > 2)) {
      push({ slot: "Afternoon", kind: "test", title: qi >= queue.length ? "Mixed mock test — full length" : "Sectional test — 20 questions", subject: null, topic: null, minutes: Math.round(dailyBudget * 0.3) });
    }
  }

  const totalMinutes = items.reduce((s, i) => s + i.minutes, 0);
  const firstPassDays = Math.max(1, Math.ceil(queue.length / 2));
  if (qi < queue.length) notes.push(`Syllabus coverage: ${qi}/${queue.length} topics fit before the exam. Reduce scope or raise daily hours.`);

  return { items, days, totalMinutes, firstPassDays, notes };
}

/**
 * Re-plan after a missed day or a low score. Carries unfinished items forward,
 * re-prioritises weak topics and never leaves yesterday's failures as clutter.
 */
export function replan(opts: {
  startDate: string; // today
  examDate: string;
  hoursPerDay: number;
  nodes: SyllabusNode[];
  weak: string[];
  pending: { title: string; subject: string | null; topic: string | null; kind: string; minutes: number; date: string }[];
}): PlanResult {
  const overdue = opts.pending.filter((p) => p.date < opts.startDate);
  const base = buildPlan({
    startDate: opts.startDate,
    examDate: opts.examDate,
    hoursPerDay: opts.hoursPerDay,
    nodes: opts.nodes,
    weak: opts.weak,
  });

  // Squeeze carried-over work into the next 3 days, weak topics first.
  const next3 = [0, 1, 2].map((i) => addDaysDate(opts.startDate, i));
  const carried = overdue
    .sort((a, b) => Number(opts.weak.includes(`${b.subject}::${b.topic}`)) - Number(opts.weak.includes(`${a.subject}::${a.topic}`)))
    .slice(0, 6);

  const extra: PlannedItem[] = carried.map((p, i) => ({
    date: next3[i % next3.length],
    slot: i < 2 ? "Catch-up" : "Catch-up (later)",
    kind: (p.kind as PlannedItem["kind"]) ?? "study",
    title: `Catch up: ${p.title.replace(/^Study: |^Revise: /, "")}`,
    subject: p.subject,
    topic: p.topic,
    minutes: Math.max(15, Math.min(45, p.minutes)),
    orderIdx: 90 + i,
  }));

  const items = [...base.items, ...extra];
  const notes = [
    ...base.notes,
    carried.length
      ? `${carried.length} unfinished session${carried.length > 1 ? "s" : ""} carried into the next 3 days. Nothing is lost.`
      : "Everything from the last week is complete — the plan simply moves forward.",
  ];
  return { ...base, items, notes };
}
