/** Library: list + upload (file, pasted text, URL, YouTube). */
import { api, badRequest, spendAi, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid, UPLOAD_DIR } from "@/lib/db";
import { extractFile, extractUrl, extractYoutube, isHttp, isYoutube } from "@/lib/extract";
import { subjectGuess, buildSummary, buildRevisionNotes, buildGlossary, buildMindMap, buildMnemonic, buildFormulaSheet } from "@/lib/engine/summarize";
import { generateCards } from "@/lib/engine/cards";
import { chunkText } from "@/lib/engine/text";
import fs from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const q = (url.searchParams.get("q") ?? "").trim();
      const folder = url.searchParams.get("folder");
      const params: unknown[] = [user.id];
      let sql = "SELECT * FROM materials WHERE user_id=?";
      if (folder && folder !== "all") {
        sql += " AND folder=?";
        params.push(folder);
      }
      if (q) {
        sql += " AND (title LIKE ? OR subject LIKE ? OR topics LIKE ? OR text LIKE ?)";
        const like = `%${q}%`;
        params.push(like, like, like, like);
      }
      sql += " ORDER BY created_at DESC LIMIT 100";
      const rows = await all<any>(sql, ...params);
      const folders = await all<{ folder: string; n: number }>(
        "SELECT folder, COUNT(*) AS n FROM materials WHERE user_id=? GROUP BY folder ORDER BY n DESC",
        user.id,
      );
      const materials: any[] = [];
      for (const m of rows) {
        materials.push({
          ...m,
          text: undefined,
          topics: safeJson(m.topics, []),
          cardCount: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE material_id=?", m.id))?.n ?? 0,
          dueCount: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE material_id=? AND due <= ?", m.id, new Date().toISOString()))?.n ?? 0,
          hasGenerated: m.generated && m.generated !== "{}",
        });
      }
      return {
        materials,
        folders: folders.length ? folders : [{ folder: "General", n: 0 }],
        total: materials.length,
        query: q,
      };
    }),
  );
}

const safeJson = (v: string, fallback: any) => {
  try { return JSON.parse(v); } catch { return fallback; }
};

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const contentType = req.headers.get("content-type") ?? "";
      let title = "";
      let text = "";
      let sourceUrl: string | null = null;
      let subject = "";
      let folder = "General";
      let kind = "text";
      let filePath: string | null = null;
      let pageCount = 0;
      let note: string | undefined;
      let needsTranscript = false;

      if (contentType.includes("multipart/form-data")) {
        const form = await req.formData();
        folder = String(form.get("folder") ?? "General") || "General";
        subject = String(form.get("subject") ?? "");
        title = String(form.get("title") ?? "");
        const link = String(form.get("url") ?? "");
        const pasted = String(form.get("text") ?? "");
        const file = form.get("file") as File | null;

        if (file && file.size > 0) {
          if (file.size > 25 * 1024 * 1024) throw badRequest("That file is over 25 MB. Split it into chapters.");
          kind = file.name.toLowerCase().endsWith(".pdf")
            ? "pdf"
            : /\.(docx?|pptx)$/i.test(file.name)
              ? file.name.toLowerCase().endsWith(".pptx") ? "pptx" : "docx"
              : /\.(png|jpe?g|webp|heic|bmp)$/i.test(file.name)
                ? "image"
                : "text";
          const buffer = Buffer.from(await file.arrayBuffer());
          const ext = path.extname(file.name) || ".bin";
          const stored = `${uid("upl")}${ext}`;
          await fs.mkdir(UPLOAD_DIR, { recursive: true });
          await fs.writeFile(path.join(UPLOAD_DIR, stored), buffer);
          filePath = stored;
          const extracted = await extractFile(buffer, file.name);
          text = extracted.text;
          pageCount = extracted.pageCount;
          note = extracted.note;
          needsTranscript = Boolean(extracted.needsTranscript) || text.trim().length < 40;
          if (!title) title = file.name.replace(/\.[^.]+$/, "");
          if (kind === "image") folder = folder === "General" ? "Handwritten" : folder;
        } else if (link) {
          sourceUrl = link;
          if (!isHttp(link)) throw badRequest("Paste a full link starting with http:// or https://");
          if (isYoutube(link)) {
            const yt = await extractYoutube(link);
            title = title || yt.title;
            text = "";
            needsTranscript = true;
            note = yt.note;
            kind = "youtube";
          } else {
            const page = await extractUrl(link);
            title = title || page.title;
            text = page.text;
            pageCount = page.pageCount;
            note = page.note;
            kind = "url";
            needsTranscript = text.trim().length < 60;
          }
        } else if (pasted.trim()) {
          text = pasted.trim();
          title = title || text.split("\n")[0].slice(0, 70);
          kind = "text";
        } else {
          throw badRequest("Add a file, paste some text, or give a link.");
        }
      } else {
        const body = (await req.json()) as any;
        title = String(body.title ?? "").trim();
        text = String(body.text ?? "").trim();
        sourceUrl = body.url ? String(body.url) : null;
        subject = String(body.subject ?? "");
        folder = String(body.folder ?? "General");
        kind = String(body.kind ?? "text");
        if (sourceUrl && !text) {
          if (isYoutube(sourceUrl)) {
            const yt = await extractYoutube(sourceUrl);
            title = title || yt.title;
            needsTranscript = true;
            note = yt.note;
            kind = "youtube";
          } else {
            const page = await extractUrl(sourceUrl);
            title = title || page.title;
            text = page.text;
            pageCount = page.pageCount;
            needsTranscript = text.trim().length < 60;
            kind = "url";
          }
        }
        if (!text && !sourceUrl) throw badRequest("There is nothing to process yet.");
      }

      await spendAi(user, 1);
      if (!title) title = text.slice(0, 60) || "Untitled material";
      const guess = subjectGuess(text || title);
      if (!subject) subject = guess.subject;

      const id = uid("mat");
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      await run(
        `INSERT INTO materials(id, user_id, title, kind, source_url, file_path, subject, topics, folder, status, progress,
          page_count, word_count, text, generated, offline, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        user.id,
        title.slice(0, 140),
        kind,
        sourceUrl,
        filePath,
        subject,
        toJson(guess.topic ? [guess.topic] : []),
        folder,
        needsTranscript ? "needs_transcript" : "processing",
        needsTranscript ? 40 : 30,
        pageCount || Math.max(1, Math.ceil(words / 420)),
        words,
        text,
        "{}",
        0,
        now(),
      );

      const material = await get<any>("SELECT * FROM materials WHERE id=?", id);
      return { material: { ...material, text: undefined, note, needsTranscript }, next: needsTranscript ? "transcript" : "process" };
    }),
  );
}
