/** In-app notifications: list, mark read, clear. */
import { api, withUser } from "@/lib/api";
import { all, get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const rows = all<any>(
        "SELECT id, title, body, kind, read, created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 40",
        user.id,
      );
      return {
        notifications: rows.map((r) => ({ ...r, read: Boolean(r.read) })),
        unread: rows.filter((r) => !r.read).length,
      };
    }),
  );
}

export async function PATCH(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      if (body.all) {
        run("UPDATE notifications SET read=1 WHERE user_id=?", user.id);
        return { ok: true, unread: 0 };
      }
      if (body.id) run("UPDATE notifications SET read=1 WHERE id=? AND user_id=?", String(body.id), user.id);
      const unread = get<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read=0", user.id)?.n ?? 0;
      return { ok: true, unread };
    }),
  );
}

export async function DELETE() {
  return api(() =>
    withUser(async (user) => {
      run("DELETE FROM notifications WHERE user_id=? AND read=1", user.id);
      return { ok: true };
    }),
  );
}
