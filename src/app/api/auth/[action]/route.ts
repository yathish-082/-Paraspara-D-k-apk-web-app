/**
 * Auth endpoints. One file, action-based:
 *   POST /api/auth/signup | login | otp-request | otp-verify | google | guest | logout | admin-demo
 *   GET  /api/auth/me
 */
import { api, badRequest, json, readJson } from "@/lib/api";
import {
  createSession, createUser, currentUser, destroySession, findByEmail, findByPhone, hashPassword,
  issueOtp, publicUser, verifyOtp, verifyPassword,
} from "@/lib/auth";
import { EXAMS } from "@/lib/exams";
import { get, today } from "@/lib/db";

type Params = { params: Promise<{ action: string }> };

export async function POST(req: Request, ctx: Params) {
  return api(async () => {
    const { action } = await ctx.params;
    const body = await readJson<Record<string, any>>(req).catch(() => ({}) as Record<string, any>);

    if (action === "signup") {
      const name = String(body.name ?? "").trim() || "Student";
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest("Enter a valid email address.");
      if (password.length < 8) throw badRequest("Use at least 8 characters for your password.");
      if (await findByEmail(email)) throw badRequest("An account with this email already exists. Sign in instead.");
      const user = await createUser({ name, email, password_hash: hashPassword(password) } as any);
      await createSession(user.id);
      return { user: publicUser(user) };
    }

    if (action === "login") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const row = await findByEmail(email);
      if (!row || !verifyPassword(password, (row as any).password_hash)) {
        throw badRequest("Email or password is incorrect.");
      }
      await createSession(row.id);
      return { user: publicUser(row) };
    }

    if (action === "otp-request") {
      const phone = String(body.phone ?? "").replace(/\D/g, "").slice(-10);
      if (phone.length !== 10) throw badRequest("Enter a 10-digit mobile number.");
      const code = await issueOtp(phone);
      const devMode = process.env.OTP_DEV_MODE !== "false";
      return {
        sent: true,
        devCode: devMode ? code : undefined,
        note: devMode
          ? "Development mode: the OTP is shown here and is always 123456. Wire an SMS gateway before launch."
          : "OTP sent by SMS.",
      };
    }

    if (action === "otp-verify") {
      const phone = String(body.phone ?? "").replace(/\D/g, "").slice(-10);
      const code = String(body.code ?? "");
      const check = await verifyOtp(phone, code);
      if (!check.ok) throw badRequest(check.message ?? "That code is not valid.");
      let user: Awaited<ReturnType<typeof createUser>> | undefined = await findByPhone(phone);
      if (!user) user = await createUser({ name: body.name ? String(body.name) : `Student ${phone.slice(-4)}`, phone });
      await createSession(user.id);
      return { user: publicUser(user) };
    }

    if (action === "google") {
      // Demo SSO: a real deployment swaps this for Google OAuth + ID-token verification.
      const email = String(body.email ?? "demo.google@studyai.app").toLowerCase();
      let user: Awaited<ReturnType<typeof createUser>> | undefined = await findByEmail(email);
      if (!user) {
        user = await createUser({ name: String(body.name ?? "Google Student"), email });
      }
      await createSession(user.id);
      return { user: publicUser(user), note: "Demo Google sign-in. Add GOOGLE_CLIENT_ID to enable real OAuth." };
    }

    if (action === "guest") {
      const user = await createUser({ name: "Guest", is_guest: 1 });
      await createSession(user.id);
      return { user: publicUser(user), note: "Guest mode includes one full quiz. Nothing is saved after you leave." };
    }

    if (action === "admin-demo") {
      const admin = await findByEmail("admin@studyai.app");
      if (!admin) throw badRequest("The demo admin account is not seeded.");
      await createSession(admin.id);
      return { user: publicUser(admin) };
    }

    if (action === "logout") {
      await destroySession();
      return { ok: true };
    }

    throw badRequest(`Unknown auth action: ${action}`);
  });
}

export async function GET(_req: Request, ctx: Params) {
  return api(async () => {
    const { action } = await ctx.params;
    if (action !== "me") throw badRequest("Unknown action.");
    const user = await currentUser();
    if (!user) return json({ user: null }, 200);
    const profile = await get<any>(
      "SELECT * FROM exam_profiles WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
      user.id,
    );
    const streak = await get<any>("SELECT * FROM streaks WHERE user_id=?", user.id) ?? { current: 0, longest: 0, xp: 0, weekly_goal: 5 };
    const dueCards = (await get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM flashcards WHERE user_id=? AND due <= ?",
      user.id,
      new Date().toISOString(),
    ))?.n ?? 0;
    const unread = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read=0", user.id))?.n ?? 0;
    const attempts = await get<{ n: number; last: string | null }>(
      "SELECT COUNT(*) AS n, MAX(submitted_at) AS last FROM attempts WHERE user_id=? AND status='submitted'",
      user.id,
    );
    return {
      user: publicUser(user),
      profile: profile
        ? {
            ...profile,
            strong_subjects: JSON.parse(profile.strong_subjects || "[]"),
            weak_subjects: JSON.parse(profile.weak_subjects || "[]"),
            exam: EXAMS.find((e) => e.id === profile.exam_id) ?? null,
            daysLeft: profile.exam_date
              ? Math.max(0, Math.round((new Date(profile.exam_date + "T00:00:00Z").getTime() - new Date(today() + "T00:00:00Z").getTime()) / 86400000))
              : null,
          }
        : null,
      streak,
      dueCards,
      unread,
      attempts: attempts?.n ?? 0,
      lastAttempt: attempts?.last ?? null,
      guestLimitReached: Boolean(user.is_guest) && (attempts?.n ?? 0) >= 1,
    };
  });
}
