/** Report a wrong question or a broken material. Every question has an entry point. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, uid } from "@/lib/db";

export const dynamic = "force-dynamic";

const REASONS = [
  "Answer seems wrong",
  "Explanation is unclear",
  "Question is ambiguous",
  "Typo or formatting problem",
  "Source or year is wrong",
  "Other",
];

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const rows = await all<any>("SELECT * FROM reports WHERE user_id=? ORDER BY created_at DESC LIMIT 50", user.id);
      return {
        reports: rows.map((r) => ({ ...r, resolved: r.status === "resolved" })),
        reasons: REASONS,
        note: "Reports go straight to the review queue. A question with an open report is hidden from new mocks until it is resolved.",
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const questionId = body.questionId ? String(body.questionId) : null;
      const materialId = body.materialId ? String(body.materialId) : null;
      if (!questionId && !materialId) throw badRequest("Nothing was selected to report.");
      if (questionId) {
        const q = await get<{ id: string }>("SELECT id FROM questions WHERE id=?", questionId);
        if (!q) throw badRequest("That question no longer exists.");
      }
      const reason = String(body.reason ?? "").trim();
      if (!REASONS.includes(reason)) throw badRequest("Pick a reason for the report.");
      const detail = String(body.detail ?? "").slice(0, 800);
      const existing = questionId
        ? await get<{ id: string }>("SELECT id FROM reports WHERE user_id=? AND question_id=? AND status='open'", user.id, questionId)
        : undefined;
      if (existing) {
        return { id: existing.id, duplicate: true, message: "You already reported this question. It is in the review queue." };
      }
      const id = uid("rep");
      await run(
        "INSERT INTO reports(id, user_id, question_id, material_id, reason, detail, status, created_at) VALUES(?,?,?,?,?,?,?,?)",
        id,
        user.id,
        questionId,
        materialId,
        reason,
        detail,
        "open",
        now(),
      );
      return {
        id,
        status: "open",
        message: "Thanks — the report is in the queue. Nothing else is needed from you.",
        next: { label: "Back to the question", kind: "back" },
      };
    }),
  );
}
