/** Submit an attempt: grade, persist, update mastery, mistakes, streak and XP. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { markAttempt } from "@/lib/engine/score";
import { exponentialAccuracy } from "@/lib/engine/score";
import { weakTopics } from "@/lib/engine/mastery";
import { touchStreak } from "@/lib/auth";
import { examById } from "@/lib/exams";

export const dynamic = "force-dynamic";

const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const quizId: string | null = body.quizId ?? null;
      const mockTestId: string | null = body.mockTestId ?? null;
      const answers: Record<string, { chosen: string | null; timeMs: number; marked?: boolean }> = body.answers ?? {};
      const durationSec = Math.max(0, Math.round(Number(body.durationSec ?? 0)));

      if (!quizId && !mockTestId) throw badRequest("Nothing to submit.");
      if (user.is_guest) {
        const used = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE user_id=? AND status='submitted'", user.id))?.n ?? 0;
        if (used >= 1) throw badRequest("Guest mode includes one free quiz. Create an account (it takes 20 seconds) to continue.");
      }

      let rows: any[] = [];
      let title = "Attempt";
      let kind = "quiz";
      let examId: string | null = null;
      let examName: string | null = null;
      let paper: string | null = null;
      let negative = 0;
      let maxMarks: number | undefined;

      if (mockTestId) {
        const mock = await get<any>("SELECT * FROM mock_tests WHERE id=? AND (user_id=? OR user_id IS NULL)", mockTestId, user.id);
        if (!mock) throw badRequest("That mock test was not found.");
        const ids: string[] = (() => {
          try { return JSON.parse(mock.question_ids); } catch { return []; }
        })();
        if (!ids.length) throw badRequest("This mock has no questions.");
        rows = await all<any>(`SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids);
        const order = new Map(ids.map((id, i) => [id, i]));
        rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        title = mock.title;
        kind = "mock";
        examId = mock.exam_id;
        examName = mock.exam_name;
        paper = mock.paper;
        negative = Number(mock.negative ?? 0);
        maxMarks = Number(mock.max_marks ?? rows.length);
      } else if (quizId) {
        const quiz = await get<any>("SELECT * FROM quizzes WHERE id=? AND user_id=?", quizId, user.id);
        if (!quiz) throw badRequest("That quiz was not found.");
        rows = await all<any>(
          `SELECT q.* FROM quiz_questions qq JOIN questions q ON q.id = qq.question_id WHERE qq.quiz_id=? ORDER BY qq.idx`,
          quizId,
        );
        title = quiz.title;
        kind = quiz.source === "retest" ? "retest" : quiz.source === "daily" ? "daily" : quiz.mode === "test" ? "quiz" : "quiz";
        if (quiz.material_id) {
          const m = await get<any>("SELECT subject FROM materials WHERE id=?", quiz.material_id);
          void m;
        }
      }

      if (!rows.length) throw badRequest("This attempt has no questions.");

      const markable = rows.map((q) => ({
        id: q.id,
        type: q.type,
        answer: String(q.answer),
        options: safeArr(q.options),
        subject: q.subject,
        topic: q.topic,
        difficulty: q.difficulty,
      }));
      const result = markAttempt(markable, answers, { negative, maxMarks });

      const attemptId = uid("att");
      const startedAt = body.startedAt ? String(body.startedAt) : now();
      await run(
        `INSERT INTO attempts(id, user_id, kind, quiz_id, mock_test_id, exam_id, exam_name, paper, title, started_at, submitted_at,
          duration_sec, score, max_score, correct, wrong, skipped, negative, accuracy, status, answers, meta)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        attemptId,
        user.id,
        kind,
        quizId,
        mockTestId,
        examId,
        examName,
        paper,
        title,
        startedAt,
        now(),
        durationSec,
        result.score,
        result.maxScore,
        result.correct,
        result.wrong,
        result.skipped,
        result.negative,
        result.accuracy,
        "submitted",
        toJson(answers),
        toJson({ negative, markedCount: result.perQuestion.filter((a) => a.marked).length }),
      );

      for (const a of result.perQuestion) {
        await run(
          `INSERT INTO attempt_answers(id, attempt_id, question_id, chosen, correct, time_ms, marked, topic, subject, difficulty)
           VALUES(?,?,?,?,?,?,?,?,?,?)`,
          uid("aa"),
          attemptId,
          a.questionId,
          a.chosen,
          a.correct ? 1 : 0,
          a.timeMs,
          a.marked ? 1 : 0,
          a.topic,
          a.subject,
          a.difficulty,
        );
      }

      // Topic mastery (exponential moving accuracy).
      const grouped = new Map<string, { subject: string; topic: string; total: number; correct: number; time: number }>();
      for (const a of result.perQuestion) {
        const key = `${a.subject}::${a.topic}`;
        const g = grouped.get(key) ?? { subject: a.subject, topic: a.topic, total: 0, correct: 0, time: 0 };
        g.total++;
        if (a.correct) g.correct++;
        g.time += a.timeMs;
        grouped.set(key, g);
      }
      for (const g of grouped.values()) {
        const prev = await get<{ attempts: number; correct: number; accuracy: number; avg_time_ms: number }>(
          "SELECT * FROM topic_mastery WHERE user_id=? AND subject=? AND topic=?",
          user.id,
          g.subject,
          g.topic,
        );
        const sample = (g.correct / g.total) * 100;
        const accuracy = prev ? exponentialAccuracy(prev.accuracy, sample, 0.35) : sample;
        await run(
          `INSERT INTO topic_mastery(id, user_id, subject, topic, attempts, correct, accuracy, avg_time_ms, last_seen)
           VALUES(?,?,?,?,?,?,?,?,?)
           ON CONFLICT(user_id, subject, topic) DO UPDATE SET
             attempts = attempts + excluded.attempts,
             correct = correct + excluded.correct,
             accuracy = excluded.accuracy,
             avg_time_ms = excluded.avg_time_ms,
             last_seen = excluded.last_seen`,
          uid("tm"),
          user.id,
          g.subject,
          g.topic,
          g.total,
          g.correct,
          Math.round(accuracy * 100) / 100,
          Math.round(g.time / g.total),
          now(),
        );
      }

      // Mistake notebook: every wrong or skipped item with an inferred reason.
      for (const a of result.perQuestion) {
        if (a.status === "correct") continue;
        const reason = a.status === "skipped" ? "skipped" : a.timeMs < 18000 ? "silly" : a.timeMs > 75000 ? "time" : "concept";
        await run(
          "INSERT INTO mistakes(id, user_id, question_id, attempt_id, reason, resolved, created_at) VALUES(?,?,?,?,?,?,?)",
          uid("mis"),
          user.id,
          a.questionId,
          attemptId,
          reason,
          0,
          now(),
        );
      }

      const xp = Math.min(60, 10 + result.correct * 2);
      const streak = await touchStreak(user.id, xp);
      await run(
        "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
        uid("ntf"),
        user.id,
        `${title} submitted`,
        `${result.correct}/${rows.length} correct · ${result.accuracy}% accuracy`,
        "report",
        1,
        now(),
      );

      const weak = weakTopics(
        await all<any>("SELECT subject, topic, attempts, correct, accuracy FROM topic_mastery WHERE user_id=?", user.id),
        4,
      );

      return {
        attemptId,
        score: result.score,
        maxScore: result.maxScore,
        correct: result.correct,
        wrong: result.wrong,
        skipped: result.skipped,
        negative: result.negative,
        accuracy: result.accuracy,
        total: rows.length,
        streak,
        xp,
        weak,
        negativeMarking: negative,
        bySubject: result.bySubject,
        byTopic: result.byTopic,
        examName: examName ?? (examId ? examById(examId)?.name : null),
        kind,
      };
    }),
  );
}
