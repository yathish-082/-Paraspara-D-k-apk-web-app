/** Profile settings: name, language, appearance, data saver, notifications. */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, parseJson, run, toJson, uid } from "@/lib/db";
import { publicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const LANGUAGES = ["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu", "pa"];

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const settings = parseJson<Record<string, any>>(user.settings, {});
      const sessions = await all<{ id: string; created_at: string; expires_at: string }>(
        "SELECT id, created_at, expires_at FROM sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 10",
        user.id,
      );
      const subscription = await get<any>(
        "SELECT plan, status, provider, amount, started_at, expires_at FROM subscriptions WHERE user_id=? ORDER BY started_at DESC LIMIT 1",
        user.id,
      );
      const usage = {
        aiUsed: user.daily_ai_day === new Date().toISOString().slice(0, 10) ? user.daily_ai_used : 0,
        aiLimit: user.plan === "pro" ? 5000 : 12,
        materials: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM materials WHERE user_id=?", user.id))?.n ?? 0,
        cards: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards WHERE user_id=?", user.id))?.n ?? 0,
        attempts: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE user_id=? AND status='submitted'", user.id))?.n ?? 0,
      };
      return {
        user: publicUser(user),
        settings: {
          theme: settings.theme ?? "system",
          fontSize: settings.fontSize ?? "md",
          reducedMotion: Boolean(settings.reducedMotion),
          lowData: Boolean(settings.lowData),
          reminders: settings.reminders ?? true,
          weeklyReport: settings.weeklyReport ?? true,
          language: user.language,
        },
        languages: LANGUAGES,
        sessions: sessions.map((s) => ({ id: s.id, createdAt: s.created_at, expiresAt: s.expires_at })),
        subscription,
        usage,
        mentorLink: user.mentor_token ? `/mentor/${user.mentor_token}` : null,
      };
    }),
  );
}

export async function PATCH(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      if (typeof body.name === "string" && body.name.trim()) {
        await run("UPDATE users SET name=? WHERE id=?", body.name.trim().slice(0, 60), user.id);
      }
      if (typeof body.language === "string") {
        if (!LANGUAGES.includes(body.language)) throw badRequest("That language is not supported yet.");
        await run("UPDATE users SET language=? WHERE id=?", body.language, user.id);
      }
      const current = parseJson<Record<string, any>>(user.settings, {});
      const next = { ...current };
      const allowedKeys = ["theme", "fontSize", "reducedMotion", "lowData", "reminders", "weeklyReport", "difficulty"] as const;
      for (const key of allowedKeys) {
        if (body.settings && key in body.settings) next[key] = body.settings[key];
      }
      if (body.settings) {
        const theme = next.theme;
        if (theme && !["light", "dark", "system"].includes(theme)) throw badRequest("Unknown theme.");
        const size = next.fontSize;
        if (size && !["sm", "md", "lg", "xl"].includes(size)) throw badRequest("Unknown font size.");
      }
      await run("UPDATE users SET settings=? WHERE id=?", toJson(next), user.id);
      let mentorLink = user.mentor_token ? `/mentor/${user.mentor_token}` : null;
      if (body.regenerateMentorToken === true) {
        const token = uid("mt").replace(/_/g, "-");
        await run("UPDATE users SET mentor_token=? WHERE id=?", token, user.id);
        mentorLink = `/mentor/${token}`;
      }
      if (body.revokeMentorToken === true) {
        await run("UPDATE users SET mentor_token=NULL WHERE id=?", user.id);
        mentorLink = null;
      }
      const updated = await get<any>("SELECT * FROM users WHERE id=?", user.id);
      return { user: publicUser(updated), settings: next, saved: true, mentorLink };
    }),
  );
}
