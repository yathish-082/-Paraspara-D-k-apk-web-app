/** Onboarding: exam profile, diagnostic test, first study plan. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, toJson, today, uid } from "@/lib/db";
import { EXAMS, examById, paperDef, syllabusFor } from "@/lib/exams";
import { buildPlan } from "@/lib/engine/plan";
import { touchStreak } from "@/lib/auth";

export const dynamic = "force-dynamic";

const LANGUAGES = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", label: "Malayalam", native: "മലയാളം" },
  { code: "mr", label: "Marathi", native: "मराठी" },
  { code: "bn", label: "Bengali", native: "বাংলা" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
];

export async function GET() {
  return api(async () => {
    return {
      exams: EXAMS.map((e) => ({
        id: e.id,
        name: e.name,
        short: e.short,
        family: e.family,
        state: e.state ?? null,
        papers: e.papers.map((p) => ({ id: p.id, name: p.name })),
        subjects: e.subjects,
      })),
      languages: LANGUAGES,
      totalQuestions: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE published=1"))?.n ?? 0,
    };
  });
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const action = String(body.action ?? "complete");

      if (action === "diagnostic") {
        const examId = String(body.examId ?? "");
        const exam = examById(examId);
        if (!exam) throw badRequest("Choose an exam first.");
        const pools = exam.papers.flatMap((p) => p.pools);
        const placeholders = pools.map(() => "?").join(",");
        const questions = await all<any>(
          `SELECT id, stem, options, subject, topic, difficulty, answer, explanation, type FROM questions
           WHERE published=1 AND needs_review=0 AND (pool IN (${placeholders}) OR subject IN (${exam.subjects.map(() => "?").join(",")}))
           ORDER BY RANDOM() LIMIT 10`,
          ...pools,
          ...exam.subjects,
        );
        if (questions.length < 5) {
          // never dead-end: fall back to a general diagnostic
          const fallback = await all<any>("SELECT id, stem, options FROM questions WHERE published=1 ORDER BY RANDOM() LIMIT 10");
          if (!fallback.length) throw badRequest("The diagnostic needs at least 5 questions in the bank.");
          return { questions: fallback.map((q) => ({ ...q, options: safeArr(q.options) })), fallback: true };
        }
        return {
          questions: questions.map((q) => ({
            id: q.id,
            stem: q.stem,
            options: safeArr(q.options),
            subject: q.subject,
            topic: q.topic,
            difficulty: q.difficulty,
          })),
          note: "10 questions, no timer. Answer honestly and the plan starts at your real level.",
        };
      }

      if (action === "grade") {
        const examId = String(body.examId ?? "");
        const answers: Record<string, string> = body.answers ?? {};
        const ids = Object.keys(answers);
        if (!ids.length) throw badRequest("Answer at least one question.");
        const rows = await all<any>(`SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids);
        const bySubject: Record<string, { total: number; correct: number }> = {};
        let correct = 0;
        for (const q of rows) {
          const isRight = String(q.answer) === String(answers[q.id]);
          if (isRight) correct++;
          const s = (bySubject[q.subject] ??= { total: 0, correct: 0 });
          s.total++;
          if (isRight) s.correct++;
        }
        const accuracy = rows.length ? Math.round((correct / rows.length) * 100) : 0;
        const level = accuracy < 40 ? "beginner" : accuracy < 68 ? "intermediate" : "advanced";
        const subjects = Object.entries(bySubject).map(([subject, v]) => ({
          subject,
          accuracy: Math.round((v.correct / v.total) * 100),
          total: v.total,
        }));
        return {
          examId,
          correct,
          total: rows.length,
          accuracy,
          level,
          bySubject: subjects.sort((a, b) => a.accuracy - b.accuracy),
          weak: subjects.filter((s) => s.accuracy < 55).map((s) => s.subject),
          strong: subjects.filter((s) => s.accuracy >= 70).map((s) => s.subject),
        };
      }

      if (action === "complete") {
        const exam = examById(String(body.examId ?? ""));
        if (!exam) throw badRequest("Choose the exam you are preparing for.");
        if (!body.examDate) throw badRequest("Add your exam date so the plan can count backwards.");
        const examDate = String(body.examDate);
        if (Number.isNaN(new Date(examDate + "T00:00:00Z").getTime())) throw badRequest("That exam date is not valid.");
        const dailyHours = Math.max(0.5, Math.min(16, Number(body.dailyHours ?? 3)));
        const language = String(body.language ?? "en");
        const paperId = body.paperId ? String(body.paperId) : exam.papers[0]?.id;
        const diagnostic = body.diagnostic ?? null;
        const level = diagnostic?.level ?? "beginner";
        const weakSubjects: string[] = Array.isArray(body.weak) && body.weak.length ? body.weak : diagnostic?.weak ?? [];
        const strongSubjects: string[] = Array.isArray(body.strong) && body.strong.length ? body.strong : diagnostic?.strong ?? [];

        await run("DELETE FROM exam_profiles WHERE user_id=?", user.id);
        const profileId = uid("exp");
        await run(
          `INSERT INTO exam_profiles(id, user_id, exam_id, exam_name, paper, exam_date, daily_hours, language, target_year, strong_subjects, weak_subjects, level, diagnostic_score, created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          profileId,
          user.id,
          exam.id,
          exam.name,
          paperId,
          examDate,
          dailyHours,
          language,
          new Date(examDate + "T00:00:00Z").getUTCFullYear(),
          toJson(strongSubjects),
          toJson(weakSubjects),
          level,
          diagnostic?.accuracy ?? null,
          now(),
        );
        await run("UPDATE users SET onboarded=1, language=? WHERE id=?", language, user.id);

        // Seed mastery from the diagnostic so weak topics are real from day one.
        if (diagnostic?.bySubject) {
          for (const s of diagnostic.bySubject as { subject: string; accuracy: number; total: number }[]) {
            await run(
              `INSERT INTO topic_mastery(id, user_id, subject, topic, attempts, correct, accuracy, avg_time_ms, last_seen)
               VALUES(?,?,?,?,?,?,?,?,?)
               ON CONFLICT(user_id, subject, topic) DO UPDATE SET accuracy=excluded.accuracy, attempts=excluded.attempts`,
              uid("tm"),
              user.id,
              s.subject,
              "Baseline (diagnostic)",
              s.total,
              Math.round((s.accuracy / 100) * s.total),
              s.accuracy,
              0,
              now(),
            );
          }
        }

        const planResult = await createPlan(user.id, {
          examId: exam.id,
          examDate,
          dailyHours,
          weak: weakSubjects,
        });

        await touchStreak(user.id, 20);
        await run(
          "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
          uid("ntf"),
          user.id,
          "Your plan is ready",
          `${planResult.items.length} sessions across ${planResult.days} days until ${exam.short}. Start with today's first block.`,
          "info",
          0,
          now(),
        );

        return {
          profile: {
            id: profileId,
            examId: exam.id,
            examName: exam.name,
            examShort: exam.short,
            examDate,
            dailyHours,
            language,
            level,
            weakSubjects,
            strongSubjects,
            daysLeft: planResult.days,
          },
          plan: {
            id: planResult.planId,
            days: planResult.days,
            sessions: planResult.items.length,
            firstDay: planResult.items.filter((i) => i.date === today()).slice(0, 4),
            notes: planResult.notes,
          },
        };
      }

      throw badRequest("Unknown onboarding action.");
    }),
  );
}

function safeArr(v: any): string[] {
  if (Array.isArray(v)) return v;
  try { return JSON.parse(v); } catch { return []; }
}

async function createPlan(
  userId: string,
  opts: { examId: string; examDate: string; dailyHours: number; weak?: string[] },
) {
  const exam = examById(opts.examId);
  const nodes: any[] = [];
  for (const t of syllabusFor(opts.examId)) {
    const mastery = await get<{ accuracy: number }>(
      "SELECT accuracy FROM topic_mastery WHERE user_id=? AND subject=? AND topic=?",
      userId,
      t.subject,
      t.topic,
    );
    nodes.push({ subject: t.subject, topic: t.topic, weight: t.weight, mastery: mastery?.accuracy ?? 0 });
  }
  const weak = opts.weak?.length
    ? opts.weak
    : (await all<any>("SELECT subject, topic FROM topic_mastery WHERE user_id=? AND attempts>=2 AND accuracy<55", userId)).map(
        (r) => `${r.subject}::${r.topic}`,
      );

  const result = buildPlan({
    startDate: today(),
    examDate: opts.examDate,
    hoursPerDay: opts.dailyHours,
    nodes: nodes.length ? nodes : [{ subject: "General Studies", topic: "Full syllabus", weight: 3, mastery: 0 }],
    weak,
    examName: exam?.name,
  });

  const planId = uid("plan");
  await run(
    "INSERT INTO study_plans(id, user_id, exam_profile_id, start_date, exam_date, hours_per_day, version, auto_replanned, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    planId,
    userId,
    null,
    today(),
    opts.examDate,
    opts.dailyHours,
    1,
    0,
    now(),
  );
  for (const item of result.items.slice(0, 400)) {
    await run(
      `INSERT INTO plan_items(id, plan_id, user_id, date, slot, kind, title, subject, topic, minutes, status, order_idx)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid("pi"),
      planId,
      userId,
      item.date,
      item.slot,
      item.kind,
      item.title,
      item.subject,
      item.topic,
      item.minutes,
      "pending",
      item.orderIdx,
    );
  }
  return { ...result, planId };
}
