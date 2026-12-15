/** Mistake notebook: review wrong/skipped items, resolve them, retest a set. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { touchStreak } from "@/lib/auth";
import { publicQuestion } from "@/lib/quiz-view";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const showResolved = url.searchParams.get("resolved") === "true";
      const filter = url.searchParams.get("reason");
      const params: unknown[] = [user.id];
      let where = "m.user_id=? AND m.resolved=?";
      params.push(showResolved ? 1 : 0);
      if (filter && filter !== "all") {
        where += " AND m.reason=?";
        params.push(filter);
      }
      const rows = await all<any>(
        `SELECT m.id, m.question_id, m.attempt_id, m.reason, m.note, m.resolved, m.created_at,
                q.stem, q.options, q.answer, q.explanation, q.subject, q.topic, q.difficulty, q.type,
                q.is_pyq, q.needs_review, q.source_ref, q.source_url, q.exam_id, q.paper, q.year, q.shift
         FROM mistakes m LEFT JOIN questions q ON q.id = m.question_id
         WHERE ${where} ORDER BY m.created_at DESC LIMIT 200`,
        ...params,
      );
      const counts = await all<{ reason: string; n: number }>(
        "SELECT reason, COUNT(*) AS n FROM mistakes WHERE user_id=? AND resolved=0 GROUP BY reason",
        user.id,
      );
      return {
        mistakes: rows.map((r) => ({
          id: r.id,
          questionId: r.question_id,
          attemptId: r.attempt_id,
          reason: r.reason,
          note: r.note,
          resolved: Boolean(r.resolved),
          createdAt: r.created_at,
          question: {
            id: r.question_id,
            stem: r.stem ?? "This question is no longer available.",
            options: safeArr(r.options),
            answer: r.answer,
            explanation: r.explanation,
            subject: r.subject,
            topic: r.topic,
            difficulty: r.difficulty,
            type: r.type,
            isPyq: Boolean(r.is_pyq),
            needsReview: Boolean(r.needs_review),
            sourceRef: r.source_ref,
            sourceUrl: r.source_url,
            examId: r.exam_id,
            paper: r.paper,
            year: r.year,
            shift: r.shift,
          },
        })),
        counts: Object.fromEntries(counts.map((c) => [c.reason, c.n])),
        total: rows.length,
      };
    }),
  );
}

export async function PATCH(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : body.id ? [String(body.id)] : [];
      if (!ids.length) throw badRequest("Pick at least one mistake.");
      const placeholders = ids.map(() => "?").join(",");
      if (typeof body.note === "string" && ids.length === 1) {
        await run("UPDATE mistakes SET note=? WHERE id=? AND user_id=?", body.note.slice(0, 500), ids[0], user.id);
      }
      if (typeof body.reason === "string" && ["concept", "silly", "time", "skipped"].includes(body.reason)) {
        await run(`UPDATE mistakes SET reason=? WHERE id IN (${placeholders}) AND user_id=?`, body.reason, ...ids, user.id);
      }
      if (typeof body.resolved === "boolean") {
        await run(`UPDATE mistakes SET resolved=? WHERE id IN (${placeholders}) AND user_id=?`, body.resolved ? 1 : 0, ...ids, user.id);
        if (body.resolved) await touchStreak(user.id, 2);
      }
      return { updated: ids.length };
    }),
  );
}

/** Build a retest quiz from unresolved mistakes. */
export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const requested: string[] = Array.isArray(body.questionIds) ? body.questionIds.map(String) : [];
      let ids = requested;
      if (!ids.length) {
        ids = (await all<{ question_id: string }>(
          "SELECT DISTINCT question_id FROM mistakes WHERE user_id=? AND resolved=0 LIMIT 20",
          user.id,
        )).map((r) => r.question_id);
      }
      if (!ids.length) throw badRequest("No unresolved mistakes yet. Take a quiz and get a few wrong first — that is how the notebook fills up.");
      const rows = await all<any>(
        `SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`,
        ...ids,
      );
      if (!rows.length) throw badRequest("Those questions are no longer available.");

      const quizId = uid("qz");
      await run(
        "INSERT INTO quizzes(id, user_id, title, topic, mode, difficulty, timer_min, source, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        quizId,
        user.id,
        "Retest · Mistake notebook",
        "Mistakes",
        "practice",
        "mixed",
        0,
        "retest",
        now(),
      );
      for (const [idx, q] of rows.entries()) {
        await run("INSERT INTO quiz_questions(quiz_id, question_id, idx) VALUES(?,?,?)", quizId, q.id, idx);
      }
      return {
        quiz: { id: quizId, title: "Retest · Mistake notebook", count: rows.length, mode: "practice" },
        questions: rows.map((q) => publicQuestion(q, false)),
      };
    }),
  );
}

const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};
