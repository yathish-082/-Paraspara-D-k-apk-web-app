/**
 * Material actions: process (build study kit), ask (grounded Q&A),
 * generate (more cards / regenerate summary), transcript (attach text).
 */
import { api, badRequest, spendAi, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { chunkText } from "@/lib/engine/text";
import { buildFormulaSheet, buildGlossary, buildMindMap, buildMnemonic, buildRevisionNotes, buildSummary, subjectGuess } from "@/lib/engine/summarize";
import { generateCards } from "@/lib/engine/cards";
import { answerFromMaterial } from "@/lib/engine/ask";
import { generateQuiz } from "@/lib/engine/quiz";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; action: string }> };

export async function POST(req: Request, ctx: Ctx) {
  return api(() =>
    withUser(async (user) => {
      const { id, action } = await ctx.params;
      const material = await get<any>("SELECT * FROM materials WHERE id=? AND user_id=?", id, user.id);
      if (!material) throw badRequest("That material was not found in your library.");
      const body = await req.json().catch(() => ({}) as any);

      if (action === "transcript") {
        const text = String(body.text ?? "").trim();
        if (text.length < 80) throw badRequest("Paste at least a paragraph so the study kit has something to work with.");
        const words = text.split(/\s+/).length;
        await run("UPDATE materials SET text=?, word_count=?, status='processing', progress=35, page_count=?, kind=? WHERE id=?", text, words, Math.max(1, Math.ceil(words / 420)), material.kind === "youtube" ? "youtube" : material.kind, id);
        return await processMaterial(user.id, id, { count: Number(body.cards ?? 16) });
      }

      if (action === "process") {
        return await processMaterial(user.id, id, { count: Number(body.cards ?? 16) });
      }

      if (action === "regenerate") {
        await spendAi(user, 1);
        await run("UPDATE materials SET generated='{}' WHERE id=?", id);
        return await processMaterial(user.id, id, { count: Number(body.cards ?? 16) });
      }

      if (action === "ask") {
        const question = String(body.question ?? "").trim();
        if (question.length < 3) throw badRequest("Type a question about this material.");
        await spendAi(user, 1);
        const chunks = await all<any>("SELECT id, idx, page, heading, text FROM chunks WHERE material_id=? ORDER BY idx", id);
        if (!chunks.length) throw badRequest("This material has not been processed yet. Tap Process to build the study kit.");
        const answer = answerFromMaterial(question, chunks);
        await run(
          "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
          uid("ntf"),
          user.id,
          "Question asked",
          question.slice(0, 120),
          "ask",
          1,
          now(),
        );
        return { ...answer, materialTitle: material.title };
      }

      if (action === "cards") {
        await spendAi(user, 1);
        const count = Math.max(4, Math.min(40, Number(body.count ?? 12)));
        const cards = generateCards(material.text, material.title, count, id + String(Date.now()));
        const created: string[] = [];
        for (const card of cards) {
          const cid = uid("crd");
          created.push(cid);
          await run(
            `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, due, state, created_at)
             VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
            cid,
            user.id,
            id,
            card.front,
            card.back,
            card.type,
            toJson(card.tags),
            card.sourceRef,
            now(),
            "new",
            now(),
          );
        }
        return { created: created.length };
      }

      if (action === "quiz-preview") {
        await spendAi(user, 1);
        const result = generateQuiz(material.text, {
          count: Math.max(1, Math.min(20, Number(body.count ?? 10))),
          difficulty: body.difficulty ?? "mixed",
          subject: material.subject ?? "General Studies",
          topic: material.title,
          seed: id + String(Date.now()),
        });
        return { questions: result.questions, rejected: result.rejected, verifyFailures: result.verifyFailures };
      }

      if (action === "search") {
        const q = String(body.query ?? "").trim();
        const chunks = await all<any>("SELECT id, idx, page, heading, text FROM chunks WHERE material_id=? ORDER BY idx", id);
        const lower = q.toLowerCase();
        const matches = chunks
          .map((c) => ({ ...c, index: c.text.toLowerCase().indexOf(lower) }))
          .filter((c) => c.index >= 0)
          .slice(0, 8)
          .map((c) => ({ page: c.page, heading: c.heading, snippet: c.text.slice(Math.max(0, c.index - 90), c.index + 160) }));
        return { matches, query: q };
      }

      throw badRequest(`Unknown material action: ${action}`);
    }),
  );
}

async function processMaterial(userId: string, id: string, opts: { count: number }) {
  const material = await get<any>("SELECT * FROM materials WHERE id=? AND user_id=?", id, userId);
  if (!material) throw badRequest("Material not found.");
  const text: string = material.text ?? "";
  if (text.trim().length < 60) {
    await run("UPDATE materials SET status='needs_transcript', progress=40 WHERE id=?", id);
    throw badRequest("This file has no readable text yet. Add a transcript to continue.");
  }

  await run("UPDATE materials SET status='processing', progress=45 WHERE id=?", id);
  const existing = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM chunks WHERE material_id=?", id))?.n ?? 0;
  if (!existing) {
    for (const c of chunkText(text)) {
      await run("INSERT INTO chunks(id, material_id, idx, page, heading, text) VALUES(?,?,?,?,?,?)", uid("chk"), id, c.idx, c.page, c.heading, c.text);
    }
  }
  await run("UPDATE materials SET progress=65 WHERE id=?", id);

  const summary = buildSummary(material.title, text);
  const notes = buildRevisionNotes(text);
  const glossary = buildGlossary(text);
  const generated = {
    summary,
    notes,
    glossary,
    mindmap: buildMindMap(material.title, text),
    mnemonic: buildMnemonic(text),
    formulas: buildFormulaSheet(text),
    generatedAt: now(),
    engine: process.env.OPENAI_API_KEY ? "llm+local" : "local-study-engine",
  };
  const guess = subjectGuess(text);

  await run(
    "UPDATE materials SET generated=?, status='ready', progress=100, subject=COALESCE(NULLIF(subject,''), ?), topics=? WHERE id=?",
    toJson(generated),
    guess.subject,
    toJson(guess.topic ? [guess.topic] : []),
    id,
  );

  const cardCount = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE material_id=?", id))?.n ?? 0;
  let cardsCreated = 0;
  if (cardCount === 0) {
    const cards = generateCards(text, material.title, Math.max(8, Math.min(24, opts.count)), id);
    for (const card of cards) {
      await run(
        `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, due, state, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        uid("crd"),
        userId,
        id,
        card.front,
        card.back,
        card.type,
        toJson(card.tags),
        card.sourceRef,
        now(),
        "new",
        now(),
      );
      cardsCreated++;
    }
  }

  return {
    material: {
      id,
      status: "ready",
      progress: 100,
      generated,
      wordCount: material.word_count,
      subject: material.subject || guess.subject,
    },
    cardsCreated,
    stages: ["Text extracted", "Chapters and chunks created", "Summary and revision notes written", "Flashcards generated", "Source links attached"],
  };
}
