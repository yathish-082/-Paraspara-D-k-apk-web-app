/** Syllabus tracker with coverage + real PYQ frequency (0 until official papers load). */
import { api, withUser } from "@/lib/api";
import { all, get, now, run } from "@/lib/db";
import { syllabusFor, examById } from "@/lib/exams";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const profile = await get<any>("SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1", user.id);
      const examId = url.searchParams.get("examId") ?? profile?.exam_id;
      if (!examId) return { needsExam: true, subjects: [], coverage: 0 };
      const exam = examById(examId);

      const rows = await all<any>(
        `SELECT st.id, st.subject, st.topic, st.weight, st.order_idx,
                COALESCE(us.status, 'not_started') AS status,
                (SELECT COUNT(*) FROM questions q WHERE q.is_pyq=1 AND q.topic=st.topic AND q.published=1) AS pyq_count
         FROM syllabus_topics st
         LEFT JOIN user_syllabus us ON us.syllabus_topic_id = st.id AND us.user_id = ?
         WHERE st.exam_id=?
         ORDER BY st.order_idx`,
        user.id,
        examId,
      );

      const mastery = await all<{ topic: string; accuracy: number; attempts: number }>(
        "SELECT topic, accuracy, attempts FROM topic_mastery WHERE user_id=?",
        user.id,
      );
      const masteryMap = new Map(mastery.map((m) => [m.topic, m]));

      const subjects = new Map<string, any>();
      for (const row of rows) {
        const bucket = subjects.get(row.subject) ?? { subject: row.subject, topics: [], done: 0, total: 0, pyq: 0 };
        const m = masteryMap.get(row.topic);
        bucket.topics.push({
          id: row.id,
          topic: row.topic,
          weight: row.weight,
          status: row.status,
          pyqCount: row.pyq_count,
          mastery: m ? Math.round(m.accuracy) : null,
          attempts: m?.attempts ?? 0,
        });
        bucket.total++;
        if (row.status === "revised" || row.status === "mastered" || row.status === "learning") bucket.done++;
        bucket.pyq += row.pyq_count;
        subjects.set(row.subject, bucket);
      }

      const list = [...subjects.values()].map((s) => ({
        ...s,
        coverage: s.total ? Math.round((s.done / s.total) * 100) : 0,
      }));
      const totalTopics = list.reduce((n, s) => n + s.total, 0);
      const doneTopics = list.reduce((n, s) => n + s.done, 0);

      return {
        exam: exam ? { id: exam.id, name: exam.name, short: exam.short } : null,
        subjects: list.sort((a, b) => b.total - a.total),
        coverage: totalTopics ? Math.round((doneTopics / totalTopics) * 100) : 0,
        totalTopics,
        doneTopics,
        pyqLoaded: rows.reduce((n, r) => n + r.pyq_count, 0),
        note:
          rows.reduce((n, r) => n + r.pyq_count, 0) === 0
            ? "PYQ frequency shows 0 because no official papers are loaded yet. Admin → PYQ import fills this automatically from real papers."
            : null,
      };
    }),
  );
}

export async function PATCH(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const topicId = String(body.topicId ?? "");
      const status = ["not_started", "learning", "revised", "mastered"].includes(body.status) ? body.status : "learning";
      const exists = await get<{ id: string }>("SELECT id FROM syllabus_topics WHERE id=?", topicId);
      if (!exists) return { error: "Topic not found." };
      await run(
        `INSERT INTO user_syllabus(user_id, syllabus_topic_id, status, updated_at) VALUES(?,?,?,?)
         ON CONFLICT(user_id, syllabus_topic_id) DO UPDATE SET status=excluded.status, updated_at=excluded.updated_at`,
        user.id,
        topicId,
        status,
        now(),
      );
      return { topicId, status };
    }),
  );
}
