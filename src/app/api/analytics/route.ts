/** Performance analytics: accuracy, speed, weak topics, weekly report, percentile. */
import { api, withUser } from "@/lib/api";
import { all, get, today, addDaysDate } from "@/lib/db";
import { weakTopics } from "@/lib/engine/mastery";
import { predictedScore, rankAndPercentile, round2 } from "@/lib/engine/score";
import { examById, paperDef } from "@/lib/exams";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const range = Math.min(180, Math.max(7, Number(new URL(req.url).searchParams.get("range") ?? 30) || 30));
      const from = addDaysDate(today(), -range);
      const profile = await get<any>("SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1", user.id);

      const attempts = await all<any>(
        `SELECT id, kind, exam_id, exam_name, title, accuracy, score, max_score, correct, wrong, skipped, negative,
                duration_sec, submitted_at
         FROM attempts WHERE user_id=? AND status='submitted' AND submitted_at >= ? ORDER BY submitted_at`,
        user.id,
        from,
      );

      const perQuestion = await all<any>(
        `SELECT aa.subject, aa.topic, aa.difficulty, aa.correct, aa.time_ms, aa.chosen
         FROM attempt_answers aa JOIN attempts a ON a.id = aa.attempt_id
         WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ?`,
        user.id,
        from,
      );

      const totals = {
        attempts: attempts.length,
        questions: perQuestion.length,
        correct: perQuestion.filter((q) => q.correct).length,
        wrong: perQuestion.filter((q) => q.chosen != null && !q.correct).length,
        skipped: perQuestion.filter((q) => q.chosen == null).length,
        studyMinutes: (await get<{ m: number }>("SELECT COALESCE(SUM(minutes),0) AS m FROM study_sessions WHERE user_id=? AND started_at >= ?", user.id, from))?.m ?? 0,
        cardsReviewed: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM card_reviews WHERE user_id=? AND reviewed_at >= ?", user.id, from))?.n ?? 0,
      };
      const accuracy = totals.questions ? round2((totals.correct / totals.questions) * 100) : 0;
      const attempted = totals.correct + totals.wrong;
      const attemptedAccuracy = attempted ? round2((totals.correct / attempted) * 100) : 0;
      const negativeLost = round2(attempts.reduce((s, a) => s + Number(a.negative ?? 0), 0));

      const bySubject = aggregate(perQuestion, "subject");
      const byTopic = aggregate(perQuestion, "topic");
      const byDifficulty = aggregate(perQuestion, "difficulty");
      const topicList = Object.entries(byTopic)
        .map(([topic, v]) => ({ topic, ...v }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 14)
        .map((t) => ({ ...t, severity: t.total >= 3 && t.accuracy < 55 ? "weak" : t.accuracy >= 75 ? "strong" : "steady" }));

      const trendMap = new Map<string, { correct: number; total: number; attempts: number }>();
      for (const a of attempts) {
        const day = String(a.submitted_at).slice(0, 10);
        const row = trendMap.get(day) ?? { correct: 0, total: 0, attempts: 0 };
        row.correct += a.correct;
        row.total += a.correct + a.wrong + a.skipped;
        row.attempts += 1;
        trendMap.set(day, row);
      }
      const trend = [...trendMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({ date, accuracy: v.total ? round2((v.correct / v.total) * 100) : 0, attempts: v.attempts }));

      // Speed vs accuracy, per attempt.
      const speedRows = await all<any>(
        `SELECT a.id, a.accuracy, ROUND(AVG(aa.time_ms)/1000.0, 1) AS avg_sec
         FROM attempts a JOIN attempt_answers aa ON aa.attempt_id = a.id
         WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ?
         GROUP BY a.id ORDER BY a.submitted_at`,
        user.id,
        from,
      );
      const speed = speedRows.map((r) => ({ attemptId: r.id, accuracy: Number(r.accuracy), avgSec: Number(r.avg_sec) }));

      const timeBuckets = [
        { label: "Under 20s", max: 20, count: 0 },
        { label: "20–40s", max: 40, count: 0 },
        { label: "40–70s", max: 70, count: 0 },
        { label: "70–120s", max: 120, count: 0 },
        { label: "Over 2 min", max: 99999, count: 0 },
      ];
      for (const q of perQuestion) {
        const sec = (q.time_ms ?? 0) / 1000;
        const bucket = timeBuckets.find((b) => sec <= b.max);
        if (bucket) bucket.count++;
      }

      // Week over week.
      const weekStart = addDaysDate(today(), -7);
      const prevStart = addDaysDate(today(), -14);
      const thisWeek = perQuestion.filter((q) => true);
      void thisWeek;
      const weekAgg = await get<any>(
        `SELECT COUNT(*) AS total, SUM(aa.correct) AS correct FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id
         WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ?`,
        user.id,
        weekStart,
      );
      const prevAgg = await get<any>(
        `SELECT COUNT(*) AS total, SUM(aa.correct) AS correct FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id
         WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ? AND a.submitted_at < ?`,
        user.id,
        prevStart,
        weekStart,
      );
      const weekAccuracy = weekAgg?.total ? round2((Number(weekAgg.correct) / Number(weekAgg.total)) * 100) : 0;
      const prevAccuracy = prevAgg?.total ? round2((Number(prevAgg.correct) / Number(prevAgg.total)) * 100) : 0;

      // Accuracy gain across the window (first half vs second half).
      const midpoint = addDaysDate(today(), -Math.round(range / 2));
      const firstHalf = perQuestion.filter((q) => {
        const a = attempts.find((x) => x.id === q.attempt_id);
        return a && String(a.submitted_at) < midpoint;
      });
      const gain = await (async () => {
        const beforeAgg = await get<any>(
          `SELECT COUNT(*) AS total, SUM(aa.correct) AS correct FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id
           WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ? AND a.submitted_at < ?`,
          user.id,
          from,
          midpoint,
        );
        const afterAgg = await get<any>(
          `SELECT COUNT(*) AS total, SUM(aa.correct) AS correct FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id
           WHERE a.user_id=? AND a.status='submitted' AND a.submitted_at >= ?`,
          user.id,
          midpoint,
        );
        const before = beforeAgg?.total ? (Number(beforeAgg.correct) / Number(beforeAgg.total)) * 100 : null;
        const after = afterAgg?.total ? (Number(afterAgg.correct) / Number(afterAgg.total)) * 100 : null;
        return before != null && after != null ? round2(after - before) : null;
      })();
      void firstHalf;

      const mastery = await all<any>("SELECT subject, topic, attempts, correct, accuracy, avg_time_ms FROM topic_mastery WHERE user_id=?", user.id);
      const weak = weakTopics(mastery, 6);

      const mistakes = await all<any>("SELECT reason, COUNT(*) AS n FROM mistakes WHERE user_id=? AND resolved=0 GROUP BY reason", user.id);
      const strengths = await all<any>("SELECT subject, topic, accuracy, attempts FROM topic_mastery WHERE user_id=? AND attempts>=3 ORDER BY accuracy DESC LIMIT 3", user.id);

      const scores = (await all<{ score: number; max_score: number }>(
        "SELECT score, max_score FROM attempts WHERE status='submitted' AND kind='mock' AND max_score > 0",
      )).map((r) => (r.score / r.max_score) * 100);
      const myBest = attempts.filter((a) => a.kind === "mock").map((a) => (a.max_score ? (a.score / a.max_score) * 100 : 0));
      const percentile = myBest.length ? rankAndPercentile(scores, Math.max(...myBest)) : null;

      const paper = profile ? paperDef(profile.exam_id, profile.paper) : null;
      const projection = paper
        ? {
            questions: paper.size,
            negative: paper.negative,
            projected: predictedScore(attemptedAccuracy || accuracy, paper.size, paper.negative),
            maxMarks: paper.size,
            note: "Projection assumes your current accuracy and a 12% skip rate. It is a planning aid, not a prediction.",
          }
        : null;

      const byDay = await all<{ date: string; minutes: number }>(
        "SELECT substr(started_at,1,10) AS date, SUM(minutes) AS minutes FROM study_sessions WHERE user_id=? AND started_at >= ? GROUP BY date ORDER BY date",
        user.id,
        addDaysDate(today(), -14),
      );

      return {
        range,
        totals: { ...totals, accuracy, attemptedAccuracy, negativeLost, meanTimeSec: perQuestion.length ? round2(perQuestion.reduce((s, q) => s + (q.time_ms ?? 0), 0) / perQuestion.length / 1000) : 0 },
        trend,
        bySubject,
        byTopic: topicList,
        byDifficulty,
        speed,
        timeBuckets,
        weekly: {
          accuracy: weekAccuracy,
          previous: prevAccuracy,
          delta: round2(weekAccuracy - prevAccuracy),
          gain,
          studyMinutes: Number(totals.studyMinutes),
          cardsReviewed: Number(totals.cardsReviewed),
          attempts: attempts.length,
        },
        weak,
        strengths,
        mistakesByReason: Object.fromEntries(mistakes.map((m) => [m.reason, m.n])),
        percentile,
        projection,
        studyByDay: byDay,
        examName: profile?.exam_name ?? null,
        hasData: perQuestion.length > 0,
      };
    }),
  );
}

function aggregate(rows: any[], field: string) {
  const map: Record<string, { total: number; correct: number; wrong: number; skipped: number; accuracy: number; avgSec: number; timeMs: number }> = {};
  for (const row of rows) {
    const key = row[field] ?? "Other";
    const agg = (map[key] ??= { total: 0, correct: 0, wrong: 0, skipped: 0, accuracy: 0, avgSec: 0, timeMs: 0 });
    agg.total++;
    agg.timeMs += row.time_ms ?? 0;
    if (row.correct) agg.correct++;
    else if (row.chosen == null) agg.skipped++;
    else agg.wrong++;
  }
  for (const key of Object.keys(map)) {
    const agg = map[key];
    agg.accuracy = agg.total ? Math.round((agg.correct / agg.total) * 1000) / 10 : 0;
    agg.avgSec = agg.total ? Math.round((agg.timeMs / agg.total / 1000) * 10) / 10 : 0;
  }
  return map;
}
