/** Mock Test Centre: catalogue with real availability + mock creation. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid } from "@/lib/db";
import { EXAMS, EXAM_FAMILIES, examById, paperDef } from "@/lib/exams";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const exams: any[] = [];
      for (const exam of EXAMS) {
        const papers: any[] = [];
        for (const paper of exam.papers) {
          const placeholders = paper.pools.map(() => "?").join(",");
          const specific = (await get<{ n: number }>(
            `SELECT COUNT(*) AS n FROM questions WHERE pool IN (${placeholders}) AND published=1 AND needs_review=0`,
            ...paper.pools,
          ))?.n ?? 0;
          const subjects = exam.subjects.map(() => "?").join(",");
          const matched = (await get<{ n: number }>(
            `SELECT COUNT(*) AS n FROM questions WHERE published=1 AND needs_review=0 AND subject IN (${subjects})`,
            ...exam.subjects,
          ))?.n ?? 0;
          const pyq = (await get<{ n: number }>(
            `SELECT COUNT(*) AS n FROM questions WHERE pool IN (${placeholders}) AND published=1 AND is_pyq=1`,
            ...paper.pools,
          ))?.n ?? 0;
          papers.push({
            id: paper.id,
            name: paper.name,
            size: paper.size,
            durationMin: paper.durationMin,
            negative: paper.negative,
            available: specific,
            matched,
            pyq,
            quickReady: Math.min(50, specific + matched),
            fullReady: specific + matched >= paper.size,
          });
        }
        exams.push({
          id: exam.id,
          name: exam.name,
          short: exam.short,
          family: exam.family,
          body: exam.body,
          state: exam.state ?? null,
          subjects: exam.subjects,
          papers,
        });
      }

      const attempts = await all<any>(
        "SELECT id, title, exam_id, exam_name, score, max_score, correct, wrong, skipped, accuracy, submitted_at, kind, duration_sec FROM attempts WHERE user_id=? AND status='submitted' ORDER BY submitted_at DESC LIMIT 12",
        user.id,
      );
      const topics = await all<{ subject: string; topic: string; n: number }>(
        "SELECT subject, topic, COUNT(*) AS n FROM questions WHERE published=1 AND needs_review=0 GROUP BY subject, topic ORDER BY n DESC LIMIT 40",
      );
      const years = await all<{ year: number; n: number }>(
        "SELECT year, COUNT(*) AS n FROM questions WHERE is_pyq=1 AND year IS NOT NULL AND published=1 GROUP BY year ORDER BY year DESC",
      );
      return {
        exams,
        families: EXAM_FAMILIES,
        attempts,
        topics,
        years,
        pyqLoaded: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE is_pyq=1"))?.n ?? 0,
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const exam = examById(String(body.examId ?? ""));
      if (!exam) throw badRequest("Pick an exam to start a mock.");
      const paper = paperDef(exam.id, body.paperId);
      if (!paper) throw badRequest("That paper does not exist for this exam.");
      const format = body.format === "full" ? "full" : "quick";
      const filter = body.filter ?? {};
      const target = format === "full" ? paper.size : Math.max(5, Math.min(50, Number(body.count ?? 50)));

      const filters: string[] = [];
      const params: unknown[] = [];
      if (filter.topic) {
        filters.push("topic = ?");
        params.push(String(filter.topic));
      }
      if (filter.difficulty && filter.difficulty !== "mixed") {
        filters.push("difficulty = ?");
        params.push(String(filter.difficulty));
      }
      if (filter.year) {
        filters.push("year = ?");
        params.push(Number(filter.year));
      }
      const extra = filters.length ? " AND " + filters.join(" AND ") : "";
      const poolPlaceholders = paper.pools.map(() => "?").join(",");

      const primary = await all<any>(
        `SELECT * FROM questions WHERE pool IN (${poolPlaceholders}) AND published=1 AND needs_review=0${extra}
         ORDER BY is_pyq DESC, RANDOM() LIMIT ?`,
        ...paper.pools,
        ...params,
        target,
      );

      let picked = primary;
      let toppedUp = 0;

      if (picked.length < target) {
        const used = new Set(picked.map((p) => p.id));
        const subjectPlaceholders = exam.subjects.map(() => "?").join(",");
        const fallback = (await all<any>(
          `SELECT * FROM questions WHERE published=1 AND needs_review=0 AND subject IN (${subjectPlaceholders})${extra}
           ORDER BY is_pyq DESC, RANDOM() LIMIT ?`,
          ...exam.subjects,
          ...params,
          target * 2,
        )).filter((q) => !used.has(q.id));
        const need = target - picked.length;
        picked = [...picked, ...fallback.slice(0, need)];
        toppedUp = Math.min(need, fallback.length);
      }

      if (!picked.length) {
        throw badRequest(
          `No verified questions are available for ${exam.short} ${paper.name} with these filters. Clear the filters, or load the official paper in Admin → PYQ import.`,
        );
      }

      if (format === "full" && picked.length < paper.size) {
        throw badRequest(
          `The full ${exam.short} format needs ${paper.size} verified questions and ${picked.length} are available. Load the official papers in Admin → PYQ import, or take the ${picked.length}-question practice mock instead.`,
        );
      }

      const size = picked.length;
      const durationMin =
        format === "full"
          ? paper.durationMin
          : Math.max(10, Math.round((size / paper.size) * paper.durationMin));
      const id = uid("mock");
      const pyqCount = picked.filter((q) => q.is_pyq).length;
      const title =
        format === "full"
          ? `${exam.short} · ${paper.name} · Full length`
          : `${exam.short} · ${paper.name} · ${size}-question mock`;

      await run(
        `INSERT INTO mock_tests(id, user_id, exam_id, exam_name, paper, title, size, duration_min, negative, max_marks, format, filter_json, question_ids, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        user.id,
        exam.id,
        exam.name,
        paper.name,
        title,
        size,
        durationMin,
        paper.negative,
        size,
        format,
        toJson({ ...filter, toppedUp }),
        toJson(picked.map((q) => q.id)),
        now(),
      );

      return {
        mock: {
          id,
          examId: exam.id,
          examName: exam.name,
          examShort: exam.short,
          paper: paper.name,
          title,
          size,
          durationMin,
          negative: paper.negative,
          maxMarks: size,
          format,
          pyqCount,
          practiceCount: size - pyqCount,
          toppedUp,
          requested: target,
          note:
            size < target
              ? `Only ${size} verified questions are available for this paper, so this mock is ${size} questions. Load official papers in Admin to unlock the full ${target}-question format.`
              : pyqCount === 0
                ? "These are clearly-labelled practice questions in the official pattern. No official PYQs are loaded for this paper yet."
                : null,
          instructions: [
            `${size} questions · ${durationMin} minutes`,
            paper.negative > 0 ? `Negative marking: ${paper.negative} mark per wrong answer` : "No negative marking",
            "Auto-save is on: if the network drops, reopen this mock and continue.",
          ],
        },
        questions: picked.map((q, i) => ({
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
      };
    }),
  );
}

const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try { return JSON.parse(v); } catch { return []; }
};
