/** One call that powers the whole home dashboard. */
import { api, withUser } from "@/lib/api";
import { all, get, today, addDaysDate } from "@/lib/db";
import { weakTopics } from "@/lib/engine/mastery";
import { examById } from "@/lib/exams";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const todayStr = today();
      const profile = await get<any>("SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1", user.id);
      const streak = await get<any>("SELECT * FROM streaks WHERE user_id=?", user.id) ?? { current: 0, longest: 0, xp: 0 };
      const exam = profile ? examById(profile.exam_id) : null;
      const daysLeft = profile?.exam_date
        ? Math.max(0, Math.round((new Date(profile.exam_date + "T00:00:00Z").getTime() - new Date(todayStr + "T00:00:00Z").getTime()) / 86400000))
        : null;

      const planItems = await all<any>(
        "SELECT * FROM plan_items WHERE user_id=? AND date=? ORDER BY order_idx",
        user.id,
        todayStr,
      );
      const overdue = (await get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM plan_items WHERE user_id=? AND date < ? AND status='pending'",
        user.id,
        todayStr,
      ))?.n ?? 0;
      const doneToday = planItems.filter((i) => i.status === "done").length;

      const dueCards = (await get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND due <= ?",
        user.id,
        new Date().toISOString(),
      ))?.n ?? 0;
      const totalCards = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=?", user.id))?.n ?? 0;
      const leeches = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND leech=1", user.id))?.n ?? 0;
      const newCards = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND reps=0", user.id))?.n ?? 0;

      const trendRows = await all<{ d: string; acc: number; n: number; score: number }>(
        `SELECT substr(submitted_at,1,10) AS d, ROUND(AVG(accuracy),1) AS acc, COUNT(*) AS n, ROUND(AVG(score),1) AS score
         FROM attempts WHERE user_id=? AND status='submitted' AND submitted_at >= ?
         GROUP BY d ORDER BY d`,
        user.id,
        addDaysDate(todayStr, -27),
      );
      const trend = trendRows.map((r) => ({ date: r.d, accuracy: Number(r.acc), attempts: Number(r.n), score: Number(r.score) }));

      const mastery = await all<any>(
        "SELECT subject, topic, attempts, correct, accuracy, avg_time_ms FROM topic_mastery WHERE user_id=? ORDER BY accuracy ASC",
        user.id,
      );
      const weak = weakTopics(mastery, 4);

      const week = await get<any>(
        `SELECT COUNT(*) AS attempts, ROUND(AVG(accuracy),1) AS accuracy, SUM(correct) AS correct, SUM(wrong) AS wrong, SUM(skipped) AS skipped
         FROM attempts WHERE user_id=? AND status='submitted' AND submitted_at >= ?`,
        user.id,
        addDaysDate(todayStr, -7),
      );
      const minutes = (await get<{ m: number }>(
        "SELECT COALESCE(SUM(minutes),0) AS m FROM study_sessions WHERE user_id=? AND started_at >= ?",
        user.id,
        addDaysDate(todayStr, -7),
      ))?.m ?? 0;

      const lastAttempt = await get<any>(
        "SELECT * FROM attempts WHERE user_id=? AND status='submitted' ORDER BY submitted_at DESC LIMIT 1",
        user.id,
      );
      const lastMaterial = await get<any>(
        "SELECT * FROM materials WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
        user.id,
      );

      let continueCard: any = null;
      if (dueCards > 0) {
        continueCard = {
          type: "flashcards",
          title: "Flashcards are due",
          subtitle: `${dueCards} card${dueCards === 1 ? "" : "s"} ready · about ${Math.max(2, Math.round(dueCards * 0.4))} min`,
          href: "/practice/flashcards",
          cta: "Review now",
        };
      } else if (lastAttempt) {
        continueCard = {
          type: "attempt",
          title: lastAttempt.title || "Last attempt",
          subtitle: `${Math.round(lastAttempt.accuracy)}% accuracy · ${lastAttempt.correct} correct of ${lastAttempt.correct + lastAttempt.wrong + lastAttempt.skipped}`,
          href: `/attempt/${lastAttempt.id}`,
          cta: "Review answers",
        };
      } else if (lastMaterial) {
        continueCard = {
          type: "material",
          title: lastMaterial.title,
          subtitle: "Summary, notes and cards are ready",
          href: `/library/${lastMaterial.id}`,
          cta: "Open material",
        };
      }

      const notifications = await all<any>(
        "SELECT id, title, body, kind, created_at FROM notifications WHERE user_id=? AND read=0 ORDER BY created_at DESC LIMIT 3",
        user.id,
      );

      const pendingRevisions = (await get<{ n: number }>(
        `SELECT COUNT(*) AS n FROM plan_items WHERE user_id=? AND date >= ? AND date <= ? AND kind='revision' AND status='pending'`,
        user.id,
        todayStr,
        addDaysDate(todayStr, 3),
      ))?.n ?? 0;

      const upcomingTest = await get<any>(
        "SELECT * FROM plan_items WHERE user_id=? AND kind='test' AND date >= ? AND status='pending' ORDER BY date LIMIT 1",
        user.id,
        todayStr,
      );

      return {
        user: { name: user.name, plan: user.plan, guest: Boolean(user.is_guest), language: user.language },
        exam: exam
          ? {
              id: exam.id,
              name: exam.name,
              short: exam.short,
              date: profile.exam_date,
              daysLeft,
              language: profile.language,
              dailyHours: profile.daily_hours,
              level: profile.level,
            }
          : null,
        streak,
        today: {
          date: todayStr,
          items: planItems,
          done: doneToday,
          total: planItems.length,
          overdue,
          pendingRevisions,
          minutesPlanned: planItems.reduce((s, i) => s + i.minutes, 0),
        },
        cards: { due: dueCards, total: totalCards, leeches, new: newCards },
        trend,
        weak,
        week: {
          attempts: Number(week?.attempts ?? 0),
          accuracy: Number(week?.accuracy ?? 0),
          correct: Number(week?.correct ?? 0),
          wrong: Number(week?.wrong ?? 0),
          skipped: Number(week?.skipped ?? 0),
          studyMinutes: Number(minutes),
        },
        continueCard,
        notifications,
        upcomingTest,
        accuracy30: trend.length ? Math.round((trend.reduce((s, t) => s + t.accuracy, 0) / trend.length) * 10) / 10 : 0,
      };
    }),
  );
}
