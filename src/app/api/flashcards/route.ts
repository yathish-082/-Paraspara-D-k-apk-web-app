/** Flashcard queue, manual cards, SM-2 reviews and leech tracking. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { newCard, nextIntervalLabel, reviewCard, type SrsCard } from "@/lib/engine/srs";
import { touchStreak } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function statsFor(userId: string) {
  const iso = new Date().toISOString();
  const day = iso.slice(0, 10);
  const due = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND due <= ?", userId, iso))?.n ?? 0;
  const total = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=?", userId))?.n ?? 0;
  const fresh = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND reps=0", userId))?.n ?? 0;
  const leeches = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND leech=1", userId))?.n ?? 0;
  const learning = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND state IN ('learning','relearning')", userId))?.n ?? 0;
  const reviewedToday = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM card_reviews WHERE user_id=? AND substr(reviewed_at,1,10)=?", userId, day))?.n ?? 0;
  return { due, total, new: fresh, leeches, learning, reviewedToday };
}

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const materialId = url.searchParams.get("materialId");
      const limit = Math.min(60, Number(url.searchParams.get("limit") ?? 20) || 20);
      const mode = url.searchParams.get("mode") ?? "due";
      const params: unknown[] = [user.id];
      let where = "user_id=?";
      if (materialId) {
        where += " AND material_id=?";
        params.push(materialId);
      }
      if (mode === "leeches") where += " AND leech=1";
      else if (mode === "all") {
        /* no due filter */
      } else where += " AND due <= ?";
      if (!materialId && mode !== "all" && mode !== "leeches") params.push(new Date().toISOString());

      const cards = await all<any>(
        `SELECT * FROM flashcards WHERE ${where} ORDER BY leech DESC, due ASC, created_at ASC LIMIT ?`,
        ...params,
        limit,
      );
      const stats = await statsFor(user.id);
      return {
        cards: cards.map((c) => ({
          ...c,
          tags: safe(c.tags),
          nextLabels: [0, 1, 2, 3].map((r) => nextIntervalLabel(toSrs(c), r as 0 | 1 | 2 | 3)),
        })),
        stats,
        mode,
      };
    }),
  );
}

const safe = (v: string) => {
  try { return JSON.parse(v); } catch { return []; }
};
const toSrs = (c: any): SrsCard => ({
  ease: c.ease,
  intervalDays: c.interval_days,
  reps: c.reps,
  lapses: c.lapses,
  due: c.due,
  state: c.state,
});

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const action = String(body.action ?? "create");

      if (action === "create") {
        const front = String(body.front ?? "").trim();
        const back = String(body.back ?? "").trim();
        if (!front || !back) throw badRequest("A card needs both a front and a back.");
        if (front.length > 600 || back.length > 1200) throw badRequest("That card is too long. Split it into two.");
        const card = newCard();
        const id = uid("crd");
        await run(
          `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, image_url, due, state, created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
          id,
          user.id,
          body.materialId ?? null,
          front,
          back,
          String(body.type ?? "basic"),
          toJson(Array.isArray(body.tags) ? body.tags : []),
          body.sourceRef ?? null,
          body.imageUrl ?? null,
          now(),
          "new",
          now(),
        );
        return { card: await get<any>("SELECT * FROM flashcards WHERE id=?", id) };
      }

      if (action === "edit") {
        const id = String(body.id ?? "");
        const card = await get<any>("SELECT * FROM flashcards WHERE id=? AND user_id=?", id, user.id);
        if (!card) throw badRequest("Card not found.");
        await run(
          "UPDATE flashcards SET front=?, back=?, type=?, image_url=COALESCE(?, image_url) WHERE id=?",
          String(body.front ?? card.front).slice(0, 600),
          String(body.back ?? card.back).slice(0, 1200),
          String(body.type ?? card.type),
          body.imageUrl ?? null,
          id,
        );
        return { card: await get<any>("SELECT * FROM flashcards WHERE id=?", id) };
      }

      if (action === "delete") {
        await run("DELETE FROM flashcards WHERE id=? AND user_id=?", String(body.id ?? ""), user.id);
        return { ok: true };
      }

      if (action === "reset") {
        const id = String(body.id ?? "");
        await run("UPDATE flashcards SET due=?, state='new', reps=0, lapses=0, leech=0, ease=2.5, interval_days=0 WHERE id=? AND user_id=?", now(), id, user.id);
        return { card: await get<any>("SELECT * FROM flashcards WHERE id=?", id) };
      }

      if (action === "review") {
        const id = String(body.cardId ?? "");
        const rating = Number(body.rating);
        if (![0, 1, 2, 3].includes(rating)) throw badRequest("Rating must be Again, Hard, Good or Easy.");
        const card = await get<any>("SELECT * FROM flashcards WHERE id=? AND user_id=?", id, user.id);
        if (!card) throw badRequest("Card not found.");
        const update = reviewCard(toSrs(card), rating as 0 | 1 | 2 | 3);
        await run(
          `UPDATE flashcards SET ease=?, interval_days=?, reps=?, lapses=?, due=?, last_review=?, state=?, leech=? WHERE id=?`,
          update.ease,
          update.intervalDays,
          update.reps,
          update.lapses,
          update.due,
          now(),
          update.state,
          update.leech ? 1 : 0,
          id,
        );
        await run(
          "INSERT INTO card_reviews(id, card_id, user_id, rating, reviewed_at, prev_interval, next_interval, elapsed_ms) VALUES(?,?,?,?,?,?,?,?)",
          uid("rev"),
          id,
          user.id,
          rating,
          now(),
          card.interval_days,
          update.intervalDays,
          Number(body.elapsedMs ?? 0),
        );
        await touchStreak(user.id, rating === 0 ? 1 : 3);
        const stats = await statsFor(user.id);
        return { card: { ...card, ...update, leech: update.leech ? 1 : 0 }, stats, xpGain: rating === 0 ? 1 : 3 };
      }

      throw badRequest("Unknown flashcard action.");
    }),
  );
}
