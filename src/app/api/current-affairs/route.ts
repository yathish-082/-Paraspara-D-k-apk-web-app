/** Current affairs capsule: daily items plus an instant 5-question quiz per item. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid, addDaysDate, today } from "@/lib/db";
import { publicQuestion } from "@/lib/quiz-view";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const category = url.searchParams.get("category");
      const days = Math.min(60, Math.max(1, Number(url.searchParams.get("days") ?? 30) || 30));
      const id = url.searchParams.get("id");
      const params: unknown[] = [addDaysDate(today(), -days)];
      let where = "date >= ?";
      if (category && category !== "all") {
        where += " AND category=?";
        params.push(category);
      }
      const rows = await all<any>(
        `SELECT * FROM current_affairs WHERE ${where} ORDER BY date DESC, id LIMIT 60`,
        ...params,
      );
      const items = rows.map((r) => ({
        ...r,
        questions: safeArr(r.questions),
      }));
      if (id) {
        const item = items.find((i) => i.id === id);
        if (!item) throw badRequest("That current-affairs item is no longer available.");
        return { item };
      }
      const categories = await all<{ category: string; n: number }>(
        "SELECT category, COUNT(*) AS n FROM current_affairs GROUP BY category ORDER BY n DESC",
      );
      const review = await all<{ n: number }>(
        "SELECT COUNT(*) AS n FROM quiz_questions qq JOIN quizzes q ON q.id = qq.quiz_id WHERE q.user_id=? AND q.source='daily'",
        user.id,
      );
      return {
        items,
        categories,
        total: items.length,
        quizzesTaken: review[0]?.n ?? 0,
        note: "Short, exam-relevant briefs. Each one has a 2-question check so you can lock it in immediately.",
      };
    }),
  );
}

/** Start a quiz from one or more current-affairs items. */
export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const itemId = String(body.itemId ?? "");
      const item = await get<any>("SELECT * FROM current_affairs WHERE id=?", itemId);
      if (!item) throw badRequest("Pick a current-affairs item to turn into a quiz.");
      const questions = safeArr(item.questions).slice(0, 10);
      if (!questions.length) throw badRequest("This item has no quiz questions attached.");

      const quizId = uid("qz");
      const title = `Current affairs · ${item.category}`;
      await run(
        "INSERT INTO quizzes(id, user_id, title, topic, mode, difficulty, timer_min, source, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        quizId,
        user.id,
        title,
        item.category,
        "practice",
        "easy",
        3,
        "daily",
        now(),
      );

      const created: any[] = [];
      for (const [idx, q] of questions.entries()) {
        const qid = uid("caq");
        const options = (q.options ?? []).map(String);
        const answer = String(q.answer ?? 0);
        await run(
          `INSERT INTO questions(id, exam_id, paper, pool, qno, subject, topic, difficulty, type, stem, options, answer,
            explanation, source_url, source_ref, is_pyq, needs_review, published, tags, language, created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          qid,
          "current-affairs",
          "Daily capsule",
          "current-affairs",
          idx + 1,
          "Current Affairs",
          item.category,
          "easy",
          "mcq",
          String(q.stem ?? ""),
          toJson(options),
          answer,
          String(q.explanation ?? ""),
          "",
          `Current affairs · ${item.headline}`,
          0,
          0,
          1,
          toJson(["current-affairs", "daily"]),
          "en",
          now(),
        );
        await run("INSERT INTO quiz_questions(quiz_id, question_id, idx) VALUES(?,?,?)", quizId, qid, idx);
        created.push({
          id: qid,
          type: "mcq",
          stem: q.stem,
          options,
          subject: "Current Affairs",
          topic: item.category,
          difficulty: "easy",
          is_pyq: 0,
          needs_review: 0,
          source_ref: `Current affairs · ${item.headline}`,
          source_url: "",
          exam_id: "current-affairs",
          paper: "Daily capsule",
        });
      }

      return {
        quiz: { id: quizId, title, count: created.length, mode: "practice", timerMin: 3 },
        questions: created.map((q) => publicQuestion(q, false)),
        source: { headline: item.headline, date: item.date, category: item.category },
      };
    }),
  );
}

const safeArr = (v: any): any[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};
