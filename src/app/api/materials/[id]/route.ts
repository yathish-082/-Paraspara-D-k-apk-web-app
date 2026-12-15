/** Single material: read, edit metadata, delete. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, parseJson, run, UPLOAD_DIR } from "@/lib/db";
import fs from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  const material = get<any>("SELECT * FROM materials WHERE id=? AND user_id=?", id, userId);
  if (!material) throw badRequest("That material was not found in your library.");
  return material;
}

export async function GET(_req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const material = await owned(user.id, id);
      const chunks = all<any>("SELECT id, idx, page, heading, text FROM chunks WHERE material_id=? ORDER BY idx", id);
      const cards = all<any>("SELECT * FROM flashcards WHERE material_id=? AND user_id=? ORDER BY created_at LIMIT 60", id, user.id);
      const quizzes = all<any>("SELECT * FROM quizzes WHERE material_id=? AND user_id=? ORDER BY created_at DESC LIMIT 10", id, user.id);
      const attempts = all<any>(
        "SELECT * FROM attempts WHERE user_id=? AND quiz_id IN (SELECT id FROM quizzes WHERE material_id=?) ORDER BY submitted_at DESC LIMIT 5",
        user.id,
        id,
      );
      return {
        material: {
          ...material,
          topics: parseJson<string[]>(material.topics, []),
          generated: parseJson<Record<string, any>>(material.generated, {}),
          chunkCount: chunks.length,
        },
        chunks,
        cards: cards.map((c) => ({ ...c, tags: parseJson<string[]>(c.tags, []) })),
        quizzes,
        attempts,
      };
    }),
  );
}

export async function PATCH(req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const material = await owned(user.id, id);
      const body = (await req.json()) as any;

      if (typeof body.text === "string" && body.text.trim()) {
        const words = body.text.trim().split(/\s+/).length;
        run(
          "UPDATE materials SET text=?, word_count=?, status='processing', progress=35, page_count=?, error=NULL WHERE id=?",
          body.text.trim(),
          words,
          Math.max(1, Math.ceil(words / 420)),
          id,
        );
      }
      if (typeof body.title === "string" && body.title.trim()) run("UPDATE materials SET title=? WHERE id=?", body.title.trim().slice(0, 140), id);
      if (typeof body.subject === "string" && body.subject.trim()) run("UPDATE materials SET subject=? WHERE id=?", body.subject.trim(), id);
      if (typeof body.folder === "string" && body.folder.trim()) run("UPDATE materials SET folder=? WHERE id=?", body.folder.trim(), id);
      if (typeof body.offline === "boolean") run("UPDATE materials SET offline=? WHERE id=?", body.offline ? 1 : 0, id);
      if (typeof body.bookmarked === "boolean") run("UPDATE materials SET bookmarked=? WHERE id=?", body.bookmarked ? 1 : 0, id);
      if (body.regenerate === true) run("UPDATE materials SET generated='{}' WHERE id=?", id);

      const updated = get<any>("SELECT * FROM materials WHERE id=?", material.id);
      return { material: { ...updated, text: undefined, topics: parseJson(updated.topics, []), generated: parseJson(updated.generated, {}) } };
    }),
  );
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id } = await ctx.params;
      const material = await owned(user.id, id);
      if (material.file_path) {
        await fs.unlink(path.join(UPLOAD_DIR, material.file_path)).catch(() => {});
      }
      run("DELETE FROM materials WHERE id=?", id);
      return { ok: true };
    }),
  );
}
