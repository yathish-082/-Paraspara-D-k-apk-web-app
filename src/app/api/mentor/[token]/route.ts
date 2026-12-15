/**
 * Mentor view: a read-only progress snapshot reachable only with the user's
 * secret mentor token. No email, phone, password or raw answers are exposed.
 */
import { api } from "@/lib/api";
import { all, get, today } from "@/lib/db";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return api(async () => {
    const { token } = await ctx.params;
    const user = await get<any>(
      "SELECT id, name, plan, mentor_token FROM users WHERE mentor_token=?",
      token,
    );
    if (!user) {
      return {
        notFound: true,
        message: "This mentor link is not valid. Ask the student to share a fresh link from Profile → Mentor access.",
      };
    }
    const profile = await get<any>(
      "SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
      user.id,
    );
    const streak = await get<any>("SELECT current, longest, xp FROM streaks WHERE user_id=?", user.id);
    const daysLeft = profile?.exam_date
      ? Math.max(0, Math.round((new Date(profile.exam_date + "T00:00:00Z").getTime() - new Date(today() + "T00:00:00Z").getTime()) / 86400000))
      : null;

    const attempts = await all<any>(
      `SELECT title, accuracy, score, max_score, correct, wrong, skipped, submitted_at
       FROM attempts WHERE user_id=? AND status='submitted' ORDER BY submitted_at DESC LIMIT 10`,
      user.id,
    );
    const perQuestion = await all<any>(
      `SELECT aa.correct, aa.chosen, aa.subject, aa.topic FROM attempt_answers aa
       JOIN attempts a ON a.id=aa.attempt_id WHERE a.user_id=? AND a.status='submitted'
       AND a.submitted_at >= date('now','-30 day')`,
      user.id,
    );
    const total = perQuestion.length;
    const correct = perQuestion.filter((q) => q.correct).length;
    const accuracy = total ? Math.round((correct / total) * 1000) / 10 : 0;

    const weak = await all<any>(
      "SELECT subject, topic, accuracy, attempts FROM topic_mastery WHERE user_id=? AND attempts>=2 AND accuracy<60 ORDER BY accuracy LIMIT 6",
      user.id,
    );

    const week = await get<any>(
      `SELECT COUNT(*) AS attempts, ROUND(AVG(accuracy),1) AS accuracy FROM attempts
       WHERE user_id=? AND status='submitted' AND submitted_at >= date('now','-7 day')`,
      user.id,
    );
    const minutes = (await get<{ m: number }>(
      "SELECT COALESCE(SUM(minutes),0) AS m FROM study_sessions WHERE user_id=? AND started_at >= date('now','-7 day')",
      user.id,
    ))?.m ?? 0;
    const planWeek = await get<any>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) AS done
       FROM plan_items WHERE user_id=? AND date BETWEEN ? AND ?`,
      user.id,
      today(),
      new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10),
    );

    const firstName = String(user.name).split(/\s+/)[0];
    return {
      student: { name: firstName, plan: user.plan },
      exam: profile
        ? {
            name: profile.exam_name,
            examDate: profile.exam_date,
            daysLeft,
            dailyHours: profile.daily_hours,
            level: profile.level,
            diagnostic: profile.diagnostic_score,
          }
        : null,
      streak: streak ?? { current: 0, longest: 0, xp: 0 },
      last30Days: { questions: total, correct, accuracy },
      thisWeek: {
        attempts: Number(week?.attempts ?? 0),
        accuracy: Number(week?.accuracy ?? 0),
        studyMinutes: Number(minutes),
        planDone: Number(planWeek?.done ?? 0),
        planTotal: Number(planWeek?.total ?? 0),
      },
      weak,
      recentAttempts: attempts.map((a) => ({
        title: a.title,
        accuracy: a.accuracy,
        score: a.score,
        maxScore: a.max_score,
        date: a.submitted_at,
        breakdown: { correct: a.correct, wrong: a.wrong, skipped: a.skipped },
      })),
      conversation: {
        title: "What to ask at the next check-in",
        prompts: weak.length
          ? [
              `Walk me through ${weak[0].topic} from the basics.`,
              "Show me the last three mistakes and the exact step I missed.",
              `Set a 20-minute target for ${weak[0].topic} before Friday.`,
            ]
          : ["Which two topics should I lock in this week?", "Tell me one bad study habit to drop."],
      },
      privacy:
        "This link is read-only and revocable. It never shows email, phone, password or individual answers. Regenerate it in Profile to disconnect.",
    };
  });
}
