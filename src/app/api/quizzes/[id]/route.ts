/** Read a quiz with its questions. Answers are hidden in test mode until submission. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, parseJson } from "@/lib/db";
import { publicQuestion } from "@/lib/quiz-view";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const quiz = await get<any>("SELECT * FROM quizzes WHERE id=? AND user_id=?", id, user.id);
      if (!quiz) throw badRequest("That quiz was not found.");
      const rows = await all<any>(
        `SELECT q.* FROM quiz_questions qq JOIN questions q ON q.id = qq.question_id
         WHERE qq.quiz_id=? ORDER BY qq.idx`,
        id,
      );
      const submitted = await get<any>(
        "SELECT * FROM attempts WHERE quiz_id=? AND user_id=? AND status='submitted' ORDER BY submitted_at DESC LIMIT 1",
        id,
        user.id,
      );
      const showAnswers = quiz.mode === "practice" || Boolean(submitted);
      return {
        quiz: { ...quiz, count: rows.length },
        questions: rows.map((q) => publicQuestion(q, showAnswers)),
        attempt: submitted
          ? { id: submitted.id, score: submitted.score, accuracy: submitted.accuracy, submittedAt: submitted.submitted_at, answers: parseJson(submitted.answers, {}) }
          : null,
      };
    }),
  );
}
