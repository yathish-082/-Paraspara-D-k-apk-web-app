/** Study planner: read the calendar, auto re-plan, tick or move sessions, log focus time. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, today, addDaysDate, uid } from "@/lib/db";
import { replan as replanEngine } from "@/lib/engine/plan";
import { syllabusFor } from "@/lib/exams";
import { touchStreak } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const days = Math.min(60, Number(new URL(req.url).searchParams.get("days") ?? 21) || 21);
      return loadPlan(user.id, days);
    }),
  );
}

async function loadPlan(userId: string, days: number) {
  const plan = await get<any>("SELECT * FROM study_plans WHERE user_id=? ORDER BY created_at DESC LIMIT 1", userId);
  const profile = await get<any>("SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1", userId);
  const from = addDaysDate(today(), -2);
  const to = addDaysDate(today(), days);
  const items = await all<any>(
    "SELECT * FROM plan_items WHERE user_id=? AND date >= ? AND date <= ? ORDER BY date, order_idx",
    userId,
    from,
    to,
  );
  const grouped = new Map<string, any[]>();
  for (const item of items) {
    const arr = grouped.get(item.date) ?? [];
    arr.push(item);
    grouped.set(item.date, arr);
  }
  const calendar = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({
      date,
      items: list,
      minutes: list.reduce((s, i) => s + i.minutes, 0),
      done: list.filter((i) => i.status === "done").length,
      total: list.length,
    }));
  const overdue = items.filter((i) => i.date < today() && i.status === "pending");
  const daysLeft = profile?.exam_date
    ? Math.max(0, Math.round((new Date(profile.exam_date + "T00:00:00Z").getTime() - new Date(today() + "T00:00:00Z").getTime()) / 86400000))
    : null;

  return {
    plan: plan
      ? {
          id: plan.id,
          startDate: plan.start_date,
          examDate: plan.exam_date,
          hoursPerDay: plan.hours_per_day,
          version: plan.version,
          autoReplanned: Boolean(plan.auto_replanned),
        }
      : null,
    profile: profile ? { examId: profile.exam_id, examName: profile.exam_name, examDate: profile.exam_date, dailyHours: profile.daily_hours } : null,
    daysLeft,
    calendar,
    today: calendar.find((d) => d.date === today()) ?? { date: today(), items: [], minutes: 0, done: 0, total: 0 },
    overdue: overdue.slice(0, 8),
    overdueCount: overdue.length,
    banner: overdue.length
      ? `${overdue.length} session${overdue.length > 1 ? "s" : ""} from the last few days are still open. Re-planning moves them into the next 3 days.`
      : null,
  };
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const action = String(body.action ?? "");

      if (action === "focus") {
        const minutes = Math.max(1, Math.min(180, Number(body.minutes ?? 25)));
        await run("INSERT INTO study_sessions(id, user_id, minutes, kind, started_at) VALUES(?,?,?,?,?)", uid("ss"), user.id, minutes, String(body.kind ?? "focus"), now());
        const streak = await touchStreak(user.id, Math.round(minutes / 5));
        return { logged: minutes, streak };
      }

      if (action !== "replan") throw badRequest("Unknown plan action.");

      const profile = await get<any>("SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1", user.id);
      if (!profile?.exam_date) throw badRequest("Add an exam date first — the plan needs a finish line.");

      const oldPlan = await get<any>("SELECT * FROM study_plans WHERE user_id=? ORDER BY created_at DESC LIMIT 1", user.id);
      const pending = await all<any>(
        "SELECT title, subject, topic, kind, minutes, date FROM plan_items WHERE user_id=? AND status='pending' AND date < ?",
        user.id,
        today(),
      );
      const nodes: any[] = [];
      for (const t of syllabusFor(profile.exam_id)) {
        const m = await get<{ accuracy: number }>(
          "SELECT accuracy FROM topic_mastery WHERE user_id=? AND subject=? AND topic=?",
          user.id,
          t.subject,
          t.topic,
        );
        nodes.push({ subject: t.subject, topic: t.topic, weight: t.weight, mastery: m?.accuracy ?? 0 });
      }
      const weak = (await all<any>("SELECT subject, topic FROM topic_mastery WHERE user_id=? AND attempts>=2 AND accuracy<58", user.id)).map(
        (r) => `${r.subject}::${r.topic}`,
      );

      const result = replanEngine({
        startDate: today(),
        examDate: profile.exam_date,
        hoursPerDay: profile.daily_hours ?? 3,
        nodes: nodes.length ? nodes : [{ subject: "General Studies", topic: "Full syllabus", weight: 3, mastery: 0 }],
        weak,
        pending,
      });

      // Keep history: past items stay, today/future pending items are superseded.
      await run("DELETE FROM plan_items WHERE user_id=? AND status='pending' AND date >= ?", user.id, today());
      if (oldPlan) await run("UPDATE plan_items SET status='moved' WHERE user_id=? AND status='pending' AND date < ?", user.id, today());

      let planId = oldPlan?.id;
      if (!planId) {
        planId = uid("plan");
        await run(
          "INSERT INTO study_plans(id, user_id, exam_profile_id, start_date, exam_date, hours_per_day, version, auto_replanned, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
          planId,
          user.id,
          profile.id,
          today(),
          profile.exam_date,
          profile.daily_hours,
          1,
          1,
          now(),
        );
      } else {
        await run("UPDATE study_plans SET version = version + 1, auto_replanned=1 WHERE id=?", planId);
      }

      for (const item of result.items.slice(0, 400)) {
        if (item.date < today()) continue;
        await run(
          `INSERT INTO plan_items(id, plan_id, user_id, date, slot, kind, title, subject, topic, minutes, status, order_idx)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
          uid("pi"),
          planId,
          user.id,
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

      const fresh = await loadPlan(user.id, 21);
      return { ...fresh, replanned: true, notes: result.notes };
    }),
  );
}

export async function PATCH(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const itemId = String(body.itemId ?? "");
      const item = await get<any>("SELECT * FROM plan_items WHERE id=? AND user_id=?", itemId, user.id);
      if (!item) throw badRequest("That session was not found in your plan.");

      if (typeof body.status === "string") {
        const status = ["pending", "done", "missed", "moved"].includes(body.status) ? body.status : "pending";
        await run("UPDATE plan_items SET status=? WHERE id=?", status, itemId);
        if (status === "done") await touchStreak(user.id, 8);
      }
      if (typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
        if (body.date < today()) throw badRequest("Sessions can only move to today or later.");
        await run("UPDATE plan_items SET date=? WHERE id=?", body.date, itemId);
      }
      if (body.minutes) await run("UPDATE plan_items SET minutes=? WHERE id=?", Math.max(5, Math.min(180, Number(body.minutes))), itemId);

      const updated = await get<any>("SELECT * FROM plan_items WHERE id=?", itemId);
      return { item: updated };
    }),
  );
}

export async function PUT(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const minutes = Math.max(1, Math.min(600, Number(body.minutes ?? 25)));
      await run("INSERT INTO study_sessions(id, user_id, minutes, kind, started_at) VALUES(?,?,?,?,?)", uid("ss"), user.id, minutes, String(body.kind ?? "focus"), now());
      const streak = await touchStreak(user.id, Math.round(minutes / 5));
      return { logged: minutes, streak };
    }),
  );
}
