/** Load a saved mock (used for resume after a network drop). */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get } from "@/lib/db";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const mock = await get<any>("SELECT * FROM mock_tests WHERE id=? AND (user_id=? OR user_id IS NULL)", id, user.id);
      if (!mock) throw badRequest("That mock test was not found.");
      const ids: string[] = (() => {
        try { return JSON.parse(mock.question_ids); } catch { return []; }
      })();
      if (!ids.length) throw badRequest("This mock has no questions.");
      const rows = await all<any>(`SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids);
      const order = new Map(ids.map((qid, i) => [qid, i]));
      rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      const submitted = await get<any>(
        "SELECT id FROM attempts WHERE mock_test_id=? AND user_id=? AND status='submitted' ORDER BY submitted_at DESC LIMIT 1",
        id,
        user.id,
      );
      return {
        mock: {
          ...mock,
          question_ids: undefined,
          filter: (() => { try { return JSON.parse(mock.filter_json); } catch { return {}; } })(),
        },
        questions: rows.map((q, i) => ({
          index: i + 1,
          id: q.id,
          type: q.type,
          stem: q.stem,
          options: safeArr(q.options),
          subject: q.subject,
          topic: q.topic,
          difficulty: q.difficulty,
          isPyq: Boolean(q.is_pyq),
          examId: q.exam_id,
          paper: q.paper,
          year: q.year,
          shift: q.shift,
        })),
        submittedAttemptId: submitted?.id ?? null,
      };
    }),
  );
}

const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try { return JSON.parse(v); } catch { return []; }
};
