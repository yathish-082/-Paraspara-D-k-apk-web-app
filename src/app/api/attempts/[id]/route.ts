/** Full review payload for one attempt: every question, answer, timing and rank. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, parseJson } from "@/lib/db";
import { rankAndPercentile } from "@/lib/engine/score";
import { examCutoffs } from "@/lib/exams";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const attempt = await get<any>("SELECT * FROM attempts WHERE id=? AND user_id=?", id, user.id);
      if (!attempt) throw badRequest("That attempt was not found.");
      if (attempt.status !== "submitted") throw badRequest("This attempt has not been submitted yet.");

      const rows = await all<any>(
        `SELECT aa.*, q.stem, q.options, q.answer, q.explanation, q.source_ref, q.source_url, q.is_pyq, q.needs_review, q.type,
                q.subject AS q_subject, q.topic AS q_topic, q.difficulty AS q_difficulty, q.exam_id, q.paper, q.year, q.shift
         FROM attempt_answers aa JOIN questions q ON q.id = aa.question_id
         WHERE aa.attempt_id=? ORDER BY aa.rowid`,
        id,
      );

      const markable = rows.map((r) => ({ id: r.question_id, type: r.type, answer: r.answer, options: parseJson<string[]>(r.options, []) }));
      const questions = rows.map((r, i) => ({
        index: i + 1,
        id: r.question_id,
        type: r.type,
        stem: r.stem,
        options: parseJson<string[]>(r.options, []),
        answer: r.answer,
        chosen: r.chosen,
        correct: Boolean(r.correct),
        status: r.chosen == null ? "skipped" : r.correct ? "correct" : "wrong",
        explanation: r.explanation,
        sourceRef: r.source_ref,
        sourceUrl: r.source_url,
        isPyq: Boolean(r.is_pyq),
        needsReview: Boolean(r.needs_review),
        subject: r.q_subject,
        topic: r.q_topic,
        difficulty: r.q_difficulty,
        timeMs: r.time_ms,
        marked: Boolean(r.marked),
        examId: r.exam_id,
        paper: r.paper,
        year: r.year,
        shift: r.shift,
      }));
      void markable;

      const scores = (await all<{ score: number; max_score: number }>(
        "SELECT score, max_score FROM attempts WHERE status='submitted' AND kind='mock' AND exam_id=?",
        attempt.exam_id,
      )).map((r) => (r.max_score ? (r.score / r.max_score) * 100 : 0));
      const mine = attempt.max_score ? (attempt.score / attempt.max_score) * 100 : 0;
      const rank = attempt.kind === "mock" ? rankAndPercentile(scores, mine) : null;

      const cuts = attempt.exam_id ? examCutoffs(attempt.exam_id) : [];
      const general = cuts.find((c) => c.category === "General") ?? cuts[0] ?? null;

      const answersMap = parseJson<Record<string, any>>(attempt.answers, {});
      const mistakes = await all<any>("SELECT * FROM mistakes WHERE attempt_id=?", id);

      return {
        attempt: {
          ...attempt,
          answers: undefined,
          meta: parseJson(attempt.meta, {}),
          markedCount: Object.values(answersMap).filter((a: any) => a?.marked).length,
        },
        questions,
        rank,
        cutoff: general
          ? {
              value: general.cutoff,
              year: general.year,
              category: general.category,
              vacancies: general.vacancies,
              verified: false,
              note: "Indicative cut-off. Confirm with the official notification before relying on it.",
            }
          : null,
        mistakes: mistakes.map((m) => ({ questionId: m.question_id, reason: m.reason })),
        bySubject: groupBy(questions, "subject"),
        byTopic: groupBy(questions, "topic"),
      };
    }),
  );
}

function groupBy(questions: any[], field: "subject" | "topic") {
  const map: Record<string, { total: number; correct: number; wrong: number; skipped: number; accuracy: number; timeMs: number }> = {};
  for (const q of questions) {
    const key = q[field] ?? "Other";
    const row = (map[key] ??= { total: 0, correct: 0, wrong: 0, skipped: 0, accuracy: 0, timeMs: 0 });
    row.total++;
    row.timeMs += q.timeMs;
    if (q.status === "correct") row.correct++;
    else if (q.status === "wrong") row.wrong++;
    else row.skipped++;
  }
  for (const key of Object.keys(map)) {
    const row = map[key];
    row.accuracy = row.total ? Math.round((row.correct / row.total) * 1000) / 10 : 0;
  }
  return map;
}
