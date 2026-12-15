/** Quiz builder: from a material, the bank, missed topics or the daily capsule. */
import { api, badRequest, spendAi, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { generateQuiz, type GenQuestion } from "@/lib/engine/quiz";
import { touchStreak } from "@/lib/auth";
import { publicQuestion } from "@/lib/quiz-view";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const limit = Math.min(30, Number(new URL(req.url).searchParams.get("limit") ?? 10) || 10);
      const rows = await all<any>(
        `SELECT q.*, (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id=q.id) AS size,
           (SELECT a.id FROM attempts a WHERE a.quiz_id=q.id AND a.user_id=q.user_id ORDER BY a.submitted_at DESC LIMIT 1) AS last_attempt
         FROM quizzes q WHERE q.user_id=? ORDER BY q.created_at DESC LIMIT ?`,
        user.id,
        limit,
      );
      return { quizzes: rows };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const source = String(body.source ?? "bank");
      const mode = body.mode === "test" ? "test" : "practice";
      const count = Math.max(1, Math.min(40, Number(body.count ?? 10)));
      const difficulty = ["easy", "medium", "hard", "mixed"].includes(body.difficulty) ? body.difficulty : "mixed";
      const timerMin = Math.max(0, Math.min(180, Number(body.timerMin ?? (mode === "test" ? Math.ceil(count * 1.2) : 0))));

      if (user.is_guest) {
        const used = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE user_id=? AND status='submitted'", user.id))?.n ?? 0;
        if (used >= 1) {
          throw badRequest("Guest mode includes one free quiz. Create an account to keep your streak and progress.");
        }
      }

      let questions: any[] = [];
      let title = "Practice quiz";
      let materialId: string | null = body.materialId ?? null;
      let topic = body.topic ?? null;
      let subject = body.subject ?? null;

      if (source === "material") {
        const material = await get<any>("SELECT * FROM materials WHERE id=? AND user_id=?", materialId, user.id);
        if (!material) throw badRequest("Pick a material first — the quiz is built from its text.");
        if (!material.text || material.text.length < 60) throw badRequest("That material has no readable text yet.");
        await spendAi(user, 1);
        const gen = generateQuiz(material.text, {
          count,
          difficulty,
          subject: material.subject ?? "General Studies",
          topic: body.topic ?? material.title,
          seed: materialId + String(Date.now()),
          types: Array.isArray(body.types) && body.types.length ? body.types : undefined,
        });
        if (!gen.questions.length) throw badRequest("Not enough usable text to build a quiz. Add a longer transcript or more pages.");
        questions = [];
        for (const [i, q] of gen.questions.entries()) questions.push(await insertGenerated(q, user.id, i));
        title = `Quiz · ${material.title}`;
        topic = body.topic ?? material.title;
        subject = material.subject ?? "General Studies";
      } else if (source === "retest" || Array.isArray(body.questionIds)) {
        const ids: string[] = (body.questionIds ?? []).slice(0, count);
        if (!ids.length) throw badRequest("No questions were selected for the retest.");
        questions = await all<any>(
          `SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`,
          ...ids,
        );
        title = body.title ? String(body.title) : "Retest · missed topics";
        topic = body.topic ?? "Weak topics";
      } else {
        const params: unknown[] = [];
        let where = "published=1 AND needs_review=0";
        if (body.topic) {
          where += " AND topic=?";
          params.push(body.topic);
        }
        if (subject) {
          where += " AND subject=?";
          params.push(subject);
        }
        if (difficulty !== "mixed") {
          where += " AND difficulty=?";
          params.push(difficulty);
        }
        if (body.pool) {
          where += " AND pool=?";
          params.push(body.pool);
        }
        const pool = await all<any>(`SELECT * FROM questions WHERE ${where} ORDER BY RANDOM() LIMIT ?`, ...params, count);
        if (!pool.length) {
          throw badRequest("No questions match those filters yet. Try another topic or difficulty, or upload material to generate a quiz.");
        }
        questions = pool;
        title = body.title ? String(body.title) : `Quiz · ${body.topic ?? subject ?? "Mixed practice"}`;
      }

      if (!questions.length) throw badRequest("No questions could be created. Try a smaller count or another topic.");

      const quizId = uid("qz");
      await run(
        "INSERT INTO quizzes(id, user_id, material_id, title, topic, mode, difficulty, timer_min, source, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        quizId,
        user.id,
        materialId,
        title,
        topic,
        mode,
        difficulty,
        timerMin,
        source,
        now(),
      );
      for (const [idx, q] of questions.entries()) {
        await run("INSERT INTO quiz_questions(quiz_id, question_id, idx) VALUES(?,?,?)", quizId, q.id, idx);
      }

      // Practice mode can safely show answers; test mode grades server-side.
      const payload = questions.map((q) => publicQuestion(q, mode === "practice"));
      await touchStreak(user.id, 2);
      return {
        quiz: {
          id: quizId,
          title,
          mode,
          timerMin,
          difficulty,
          source,
          materialId,
          count: questions.length,
          topic,
          subject,
        },
        questions: payload,
      };
    }),
  );
}

async function insertGenerated(q: GenQuestion, userId: string, idx: number) {
  const id = uid("gq");
  await run(
    `INSERT INTO questions(id, exam_id, paper, pool, qno, subject, topic, difficulty, type, stem, options, answer,
      explanation, source_url, source_ref, is_pyq, needs_review, published, tags, language, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    "generated",
    "Material practice",
    "generated",
    idx + 1,
    q.subject,
    q.topic,
    q.difficulty,
    q.type,
    q.stem,
    toJson(q.options),
    q.answer,
    q.explanation,
    "",
    q.sourceRef,
    0,
    q.needsReview ? 1 : 0,
    1,
    toJson([...q.tags, "ai-generated"]),
    "en",
    now(),
  );
  return { id, ...q, options: q.options, is_pyq: 0, needs_review: q.needsReview ? 1 : 0, source_ref: q.sourceRef, source_url: "", exam_id: "generated", paper: "Material practice" };
}
