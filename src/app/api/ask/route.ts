/** AI doubt solver. Grounded in the student's own material; otherwise method-only. */
import { api, badRequest, spendAi, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { solveDoubt } from "@/lib/engine/ask";
import { touchStreak } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const question = String(body.question ?? "").trim();
      if (question.length < 4) throw badRequest("Type the doubt you want to work through.");
      if (question.length > 1200) throw badRequest("Trim the question to the actual doubt.");

      const materialId: string | null = body.materialId ?? null;
      const params: unknown[] = [user.id];
      let where = "c.material_id IN (SELECT id FROM materials WHERE user_id=?)";
      if (materialId) {
        where += " AND c.material_id=?";
        params.push(materialId);
      }
      const chunks = await all<any>(
        `SELECT c.id, c.idx, c.page, c.heading, c.text FROM chunks c WHERE ${where} ORDER BY c.material_id, c.idx LIMIT 400`,
        ...params,
      );

      await spendAi(user, 1);
      const result = solveDoubt(question, chunks);
      await touchStreak(user.id, 1);

      const id = uid("dbt");
      await run(
        "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
        uid("ntf"),
        user.id,
        "Doubt solved",
        question.slice(0, 120),
        "ask",
        1,
        now(),
      );

      return {
        id,
        question,
        ...result,
        engines: {
          retrieval: "BM25 over your uploaded chunks",
          method: "local study engine",
          llm: Boolean(process.env.OPENAI_API_KEY) ? "configured" : "not configured",
        },
        studyMinutes: 5,
        suggest: [
          chunks.length ? { label: "Ask the document", href: materialId ? `/library/${materialId}` : "/library" } : null,
          { label: "Make flashcards from your mistakes", href: "/practice/mistakes" },
          { label: "Take a 10-question quiz", href: "/practice/quiz" },
        ].filter(Boolean),
      };
    }),
  );
}

/** Save a doubt answer as a flashcard so it comes back at the right time. */
export async function PUT(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const front = String(body.front ?? body.question ?? "").trim();
      const back = String(body.back ?? "").trim();
      if (!front || !back) throw badRequest("A card needs a question and an answer.");
      const id = uid("crd");
      await run(
        `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, due, state, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        user.id,
        body.materialId ?? null,
        front.slice(0, 600),
        back.slice(0, 1200),
        "basic",
        toJson(["doubt", "saved"]),
        body.sourceRef ?? null,
        now(),
        "new",
        now(),
      );
      const card = await get<any>("SELECT * FROM flashcards WHERE id=?", id);
      return { card: { ...card, tags: safeArr(card.tags) } };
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
