/**
 * Community: question discussions, study rooms and a calm leaderboard.
 * Study rooms reuse the discussions table with a `room:<id>` key so the schema
 * stays simple and every message is still reportable.
 */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, uid, addDaysDate, today } from "@/lib/db";

export const dynamic = "force-dynamic";

const ROOMS = [
  { id: "upsc-2027", name: "UPSC 2027", topic: "Prelims + Mains, daily targets", emoji: "🏛️" },
  { id: "state-psc", name: "State PSC", topic: "APPSC, TGPSC, KPSC and more", emoji: "🗺️" },
  { id: "ssc-rrb", name: "SSC & Railways", topic: "Quant, reasoning, speed drills", emoji: "🚆" },
  { id: "defence", name: "Defence", topic: "NDA, CDS, CAPF", emoji: "🎖️" },
  { id: "telugu", name: "తెలుగు అభ్యాసకులు", topic: "Telugu-medium study group", emoji: "📚" },
];

const MASK = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

export async function GET(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const url = new URL(req.url);
      const mode = url.searchParams.get("mode") ?? "hub";
      const questionId = url.searchParams.get("questionId");
      const roomId = url.searchParams.get("room");

      if (questionId) {
        const rows = await all<any>(
          "SELECT id, user_id, author, body, status, created_at FROM discussions WHERE question_id=? AND status='visible' ORDER BY created_at ASC LIMIT 100",
          questionId,
        );
        const question = await get<any>(
          "SELECT id, stem, subject, topic, options, answer, explanation, is_pyq FROM questions WHERE id=?",
          questionId,
        );
        return {
          question: question
            ? { ...question, options: safeArr(question.options), isPyq: Boolean(question.is_pyq), answer: undefined }
            : null,
          messages: rows.map((r) => ({ ...r, mine: r.user_id === user.id })),
          count: rows.length,
        };
      }

      if (roomId) {
        const room = ROOMS.find((r) => r.id === roomId);
        if (!room) throw badRequest("That study room does not exist.");
        const rows = await all<any>(
          "SELECT id, user_id, author, body, created_at FROM discussions WHERE question_id=? AND status='visible' ORDER BY created_at ASC LIMIT 80",
          `room:${roomId}`,
        );
        const todayCount = rows.filter((r) => String(r.created_at).slice(0, 10) === today()).length;
        return {
          room,
          messages: rows.map((r) => ({ ...r, mine: r.user_id === user.id })),
          todayCount,
          rule: "Keep it useful: one doubt or one win per message. No personal attacks, no spam links.",
        };
      }

      if (mode === "leaderboard") {
        const rows = await all<any>(
          `SELECT s.user_id, s.current, s.longest, s.xp, u.name, u.plan
           FROM streaks s JOIN users u ON u.id = s.user_id
           WHERE u.is_guest=0 AND u.role='student' AND u.email IS NOT NULL
           ORDER BY s.xp DESC, s.current DESC LIMIT 20`,
        );
        const mineRow = await get<any>(
          "SELECT s.xp, s.current FROM streaks s WHERE s.user_id=?",
          user.id,
        );
        const ahead = mineRow
          ? (await get<{ n: number }>("SELECT COUNT(*) AS n FROM streaks s JOIN users u ON u.id=s.user_id WHERE u.is_guest=0 AND s.xp > ?", mineRow.xp))?.n ?? 0
          : 0;
        return {
          scope: "All students on this Paraspara Dīkṣā database",
          leaderboard: rows.map((r, i) => ({
            rank: i + 1,
            name: MASK(r.name),
            xp: r.xp,
            streak: r.current,
            you: r.user_id === user.id,
            plan: r.plan,
          })),
          me: mineRow
            ? { xp: mineRow.xp, streak: mineRow.current, rank: ahead + 1, aheadOf: ahead }
            : { xp: 0, streak: 0, rank: null, aheadOf: 0 },
          note: "XP comes from real study actions: quizzes, card reviews and completed sessions. No paid boosts.",
        };
      }

      // Hub: recent discussions + rooms + top three.
      const recent = await all<any>(
        `SELECT d.id, d.question_id, d.author, d.body, d.created_at, q.stem, q.subject, q.topic
         FROM discussions d LEFT JOIN questions q ON q.id = d.question_id
         WHERE d.status='visible' AND d.question_id NOT LIKE 'room:%'
         ORDER BY d.created_at DESC LIMIT 12`,
      );
      const counts = await all<{ room: string; n: number }>(
        `SELECT substr(question_id, 6) AS room, COUNT(*) AS n FROM discussions
         WHERE question_id LIKE 'room:%' AND status='visible' AND created_at >= ? GROUP BY question_id`,
        `${addDaysDate(today(), -7)}T00:00:00.000Z`,
      );
      const countMap = new Map(counts.map((c) => [c.room, c.n]));
      return {
        rooms: ROOMS.map((r) => ({ ...r, messages7d: countMap.get(r.id) ?? 0 })),
        recent: recent.map((r) => ({ ...r, mine: false, preview: String(r.body).slice(0, 160) })),
        rules: [
          "Discuss the question, not the person.",
          "No full question dumps — link the question and explain your doubt.",
          "Report anything that leaks an answer key for a live test.",
        ],
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      if (user.is_guest) throw badRequest("Create a free account to post. Guests can read but not write.");
      const body = (await req.json()) as any;
      const text = String(body.body ?? "").trim();
      if (text.length < 3) throw badRequest("Write at least a few words.");
      if (text.length > 1200) throw badRequest("Keep a message under 1200 characters.");
      const todayStr = today();
      const postedToday = (await get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM discussions WHERE user_id=? AND created_at >= ?",
        user.id,
        `${todayStr}T00:00:00.000Z`,
      ))?.n ?? 0;
      if (postedToday >= 20) throw badRequest("That is 20 messages today. Take a breath and come back tomorrow.");

      const room = body.room ? String(body.room) : null;
      const questionId = room ? `room:${room}` : String(body.questionId ?? "");
      if (room && !ROOMS.some((r) => r.id === room)) throw badRequest("That study room does not exist.");
      if (!room) {
        const q = await get<{ id: string }>("SELECT id FROM questions WHERE id=?", questionId);
        if (!q) throw badRequest("That question does not exist.");
      }
      const id = uid("dis");
      await run(
        "INSERT INTO discussions(id, question_id, user_id, author, body, status, created_at) VALUES(?,?,?,?,?,?,?)",
        id,
        questionId,
        user.id,
        MASK(user.name),
        text,
        "visible",
        now(),
      );
      return {
        message: { id, author: MASK(user.name), body: text, mine: true, created_at: now() },
        moderation: "Visible immediately. Reported messages are reviewed and can be hidden.",
      };
    }),
  );
}

export async function DELETE(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const id = new URL(req.url).searchParams.get("id");
      if (!id) throw badRequest("Which message should be removed?");
      await run("UPDATE discussions SET status='hidden' WHERE id=? AND user_id=?", id, user.id);
      return { ok: true };
    }),
  );
}

const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};
