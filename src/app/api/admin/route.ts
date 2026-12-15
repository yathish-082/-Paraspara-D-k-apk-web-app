/** Admin: overview, PYQ import, the review queue, and owner-level people control. */
import { api, badRequest, requireAdmin, requireOwner, withUser } from "@/lib/api";
import { all, get, now, run, toJson, uid, setFlag, getFlag, today, addDaysDate } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { EXAMS, examById, paperDef } from "@/lib/exams";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      requireAdmin(user);
      const totals = {
        users: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE is_guest=0"))?.n ?? 0,
        guests: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE is_guest=1"))?.n ?? 0,
        pro: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE plan='pro'"))?.n ?? 0,
        materials: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM materials"))?.n ?? 0,
        cards: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM flashcards"))?.n ?? 0,
        attempts: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE status='submitted'"))?.n ?? 0,
        questions: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE is_pyq=0"))?.n ?? 0,
        pyq: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE is_pyq=1"))?.n ?? 0,
        needsReview: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE needs_review=1"))?.n ?? 0,
        openReports: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM reports WHERE status='open'"))?.n ?? 0,
        needsTranscript: (await get<{ n: number }>("SELECT COUNT(*) AS n FROM materials WHERE status='needs_transcript'"))?.n ?? 0,
      };

      const reviewQueue = await all<any>(
        `SELECT q.id, q.exam_id, q.paper, q.pool, q.year, q.shift, q.qno, q.subject, q.topic, q.difficulty,
                q.stem, q.options, q.answer, q.explanation, q.source_url, q.source_ref, q.is_pyq, q.published, q.created_at
         FROM questions q
         WHERE (q.needs_review=1 OR (q.is_pyq=1 AND q.published=0))
           AND q.tags NOT LIKE '%"rejected"%'
         ORDER BY q.created_at DESC LIMIT 60`,
      );
      const reports = await all<any>(
        `SELECT r.*, q.stem, q.answer, q.explanation, q.is_pyq, q.published, q.needs_review
         FROM reports r LEFT JOIN questions q ON q.id = r.question_id
         WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 50`,
      );
      const flags = await all<{ key: string; value: string }>("SELECT * FROM flags ORDER BY key");
      const imports = await all<any>(
        `SELECT exam_id, paper, year, COUNT(*) AS n, SUM(published) AS published, SUM(needs_review) AS review,
                MAX(created_at) AS last_at
         FROM questions WHERE is_pyq=1 GROUP BY exam_id, paper, year ORDER BY year DESC, last_at DESC`,
      );
      const catalogue = EXAMS.map((e) => ({
        id: e.id,
        name: e.name,
        short: e.short,
        papers: e.papers.map((p) => ({ id: p.id, name: p.name, size: p.size, durationMin: p.durationMin, negative: p.negative })),
      }));

      const sevenDays = await all<any>(
        `SELECT substr(submitted_at,1,10) AS d, COUNT(*) AS attempts, ROUND(AVG(accuracy),1) AS accuracy
         FROM attempts WHERE status='submitted' AND submitted_at >= ? GROUP BY d ORDER BY d`,
        addDaysDate(today(), -7),
      );

      const isOwner = user.role === "owner";
      const people = isOwner
        ? (await all<any>(
            `SELECT u.id, u.name, u.email, u.phone, u.role, u.plan, u.is_guest, u.created_at,
                    (SELECT COUNT(*) FROM attempts a WHERE a.user_id=u.id AND a.status='submitted') AS attempts,
                    (SELECT COUNT(*) FROM materials m WHERE m.user_id=u.id) AS materials,
                    (SELECT COUNT(*) FROM sessions s WHERE s.user_id=u.id AND s.expires_at > ?) AS sessions
             FROM users u
             ORDER BY CASE u.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.created_at DESC`,
            now(),
          )).map((p) => ({ ...p, is_guest: Boolean(p.is_guest) }))
        : [];

      return {
        owner: isOwner,
        me: { id: user.id, role: user.role },
        people,
        totals,
        reviewQueue: reviewQueue.map((q) => ({ ...q, options: safeArr(q.options), isPyq: Boolean(q.is_pyq), published: Boolean(q.published) })),
        reports,
        flags,
        imports,
        catalogue,
        activity: sevenDays,
        payments: await getFlag("payments", "sandbox"),
        note:
          totals.pyq === 0
            ? "No official PYQ paper has been imported yet. Practice questions are clearly labelled and never shown as PYQ."
            : "Imported PYQs carry the real paper, year and source URL. Anything without an answer key waits in the review queue.",
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      requireAdmin(user);
      const body = (await req.json()) as any;
      const action = String(body.action ?? "");

      if (action === "import") {
        return importPaper(body);
      }

      if (action === "approve" || action === "unpublish") {
        const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : [];
        if (!ids.length) throw badRequest("Select at least one question.");
        const placeholders = ids.map(() => "?").join(",");
        if (action === "approve") {
          for (const id of ids) {
            const q = await get<any>("SELECT * FROM questions WHERE id=?", id);
            if (!q) continue;
            if (!q.answer && q.answer !== "0") {
              throw badRequest("One of these questions has no answer key. Fix the key before approving.");
            }
            if (q.is_pyq && !q.source_url) {
              throw badRequest("A PYQ needs its official source URL before it can be published.");
            }
          }
          await run(`UPDATE questions SET published=1, needs_review=0 WHERE id IN (${placeholders})`, ...ids);
          for (const id of ids) {
            await run(
              "UPDATE reports SET status='resolved', resolved_at=? WHERE question_id=? AND status='open'",
              now(),
              id,
            );
          }
        } else {
          await run(`UPDATE questions SET published=0 WHERE id IN (${placeholders})`, ...ids);
        }
        return { updated: ids.length, action };
      }

      if (action === "reject") {
        const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : [];
        if (!ids.length) throw badRequest("Select at least one question.");
        for (const id of ids) {
          const q = await get<any>("SELECT tags FROM questions WHERE id=?", id);
          const tags = safeArr(q?.tags);
          await run(
            "UPDATE questions SET published=0, needs_review=0, tags=? WHERE id=?",
            toJson([...new Set([...tags, "rejected"])]),
            id,
          );
        }
        return { rejected: ids.length };
      }

      if (action === "resolve-report") {
        const id = String(body.id ?? "");
        const resolution = body.resolution === "fixed" ? "fixed" : "dismissed";
        const report = await get<any>("SELECT * FROM reports WHERE id=?", id);
        if (!report) throw badRequest("That report was not found.");
        await run("UPDATE reports SET status='resolved', resolved_at=? WHERE id=?", now(), id);
        if (resolution === "fixed" && report.question_id) {
          await run("UPDATE questions SET needs_review=1, published=0 WHERE id=?", report.question_id);
        }
        return { id, resolution };
      }

      if (action === "set-flag") {
        const key = String(body.key ?? "");
        const value = String(body.value ?? "");
        if (!/^[a-z_]{2,40}$/.test(key)) throw badRequest("Invalid flag key.");
        if (!value || value.length > 60) throw badRequest("Invalid flag value.");
        await setFlag(key, value);
        return { key, value };
      }

      if (action === "save-question") {
        const id = String(body.id ?? "");
        const q = await get<any>("SELECT * FROM questions WHERE id=?", id);
        if (!q) throw badRequest("Question not found.");
        const options = Array.isArray(body.options) ? body.options.map(String).slice(0, 6) : safeArr(q.options);
        const answer = String(body.answer ?? q.answer);
        if (!options[Number(answer)]) throw badRequest("The answer must point to one of the options.");
        await run(
          "UPDATE questions SET stem=?, options=?, answer=?, explanation=?, subject=?, topic=?, source_url=?, needs_review=0 WHERE id=?",
          String(body.stem ?? q.stem),
          toJson(options),
          answer,
          String(body.explanation ?? q.explanation),
          String(body.subject ?? q.subject),
          String(body.topic ?? q.topic),
          String(body.sourceUrl ?? q.source_url),
          id,
        );
        return { id, saved: true };
      }

      /* ----------------------- owner: people & access ----------------------- */

      if (action === "save-user") {
        requireOwner(user);
        const id = String(body.id ?? "");
        const target = await get<any>("SELECT * FROM users WHERE id=?", id);
        if (!target) throw badRequest("That account was not found.");

        const name = String(body.name ?? target.name).trim().slice(0, 80) || target.name;
        const email = body.email === undefined ? target.email : String(body.email ?? "").trim().toLowerCase() || null;
        const plan = body.plan === undefined ? target.plan : body.plan === "pro" ? "pro" : "free";
        const role = body.role === undefined ? target.role : String(body.role);
        if (!["student", "admin", "owner"].includes(role)) throw badRequest("Choose student, admin or owner.");
        if (email !== null && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest("Enter a valid email address.");
        if (email && await get<{ id: string }>("SELECT id FROM users WHERE lower(email)=? AND id<>?", email, id)) {
          throw badRequest("Another account already uses that email.");
        }
        if (target.role === "owner" && role !== "owner") {
          const owners = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role='owner'"))?.n ?? 0;
          if (owners <= 1) throw badRequest("This is the only owner account. Promote another owner before changing it.");
        }
        await run("UPDATE users SET name=?, email=?, plan=?, role=? WHERE id=?", name, email, plan, role, id);
        return { id, updated: true, message: `${name} updated${role !== target.role ? ` · role ${role}` : ""}.` };
      }

      if (action === "create-user") {
        requireOwner(user);
        const name = String(body.name ?? "").trim().slice(0, 80) || "New account";
        const email = String(body.email ?? "").trim().toLowerCase();
        const password = String(body.password ?? "");
        const role = ["student", "admin", "owner"].includes(String(body.role)) ? String(body.role) : "student";
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest("Enter a valid email address.");
        if (password.length < 8) throw badRequest("Use at least 8 characters for the password.");
        if (await get<{ id: string }>("SELECT id FROM users WHERE lower(email)=?", email)) throw badRequest("An account with this email already exists.");
        const id = uid("usr");
        await run(
          `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, settings, mentor_token, created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          id,
          name,
          email,
          null,
          hashPassword(password),
          role,
          "en",
          "free",
          0,
          1,
          "{}",
          null,
          now(),
        );
        await run("INSERT INTO streaks(user_id, current, longest, last_active, xp) VALUES(?,?,?,?,?)", id, 0, 0, null, 0);
        return { id, created: true, message: `${name} created as ${role}. They can sign in with ${email}.` };
      }

      if (action === "reset-password") {
        requireOwner(user);
        const id = String(body.id ?? "");
        const password = String(body.password ?? "");
        if (password.length < 8) throw badRequest("Use at least 8 characters for the password.");
        const target = await get<any>("SELECT * FROM users WHERE id=?", id);
        if (!target) throw badRequest("That account was not found.");
        await run("UPDATE users SET password_hash=? WHERE id=?", hashPassword(password), id);
        // Sign the account out everywhere so the new password is the only way back in.
        await run("DELETE FROM sessions WHERE user_id=?", id);
        return { id, reset: true, message: `Password changed for ${target.name}. Their old sessions were signed out.` };
      }

      if (action === "delete-user") {
        requireOwner(user);
        const id = String(body.id ?? "");
        if (id === user.id) throw badRequest("You cannot delete the account you are signed in with.");
        const target = await get<any>("SELECT * FROM users WHERE id=?", id);
        if (!target) throw badRequest("That account was not found.");
        if (target.role === "owner") throw badRequest("Owner accounts cannot be deleted. Change the role first.");
        try {
          await run("DELETE FROM users WHERE id=?", id);
        } catch {
          throw badRequest("This account still owns records that block deletion. Change its role or keep it instead.");
        }
        return { id, deleted: true, message: `${target.name} deleted.` };
      }

      throw badRequest("Unknown admin action.");
    }),
  );
}

async function importPaper(body: any) {
  const exam = examById(String(body.examId ?? ""));
  if (!exam) throw badRequest("Choose the exam this paper belongs to.");
  const paper = paperDef(exam.id, body.paperId);
  if (!paper) throw badRequest("Choose the paper.");
  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 1) {
    throw badRequest("Enter the actual paper year.");
  }
  const questions: any[] = Array.isArray(body.questions) ? body.questions : [];
  if (!questions.length) throw badRequest("Paste at least one question.");
  if (questions.length > 300) throw badRequest("Import one paper at a time (max 300 questions).");
  const sourceUrl = String(body.sourceUrl ?? "").trim();
  if (!/^https?:\/\//.test(sourceUrl)) throw badRequest("The official source URL is required. PYQs are never imported without one.");
  const autoApprove = await getFlag("pyq_auto_approve", "off") === "on";
  const shift = body.shift ? String(body.shift).slice(0, 40) : null;

  let inserted = 0;
  let needsReview = 0;
  let duplicates = 0;

  for (const raw of questions) {
    const stem = String(raw.stem ?? raw.question ?? "").trim();
    if (stem.length < 10) continue;
    const options = (raw.options ?? []).map((o: any) => String(o).trim()).filter(Boolean);
    if (options.length < 2 || options.length > 6) continue;
    let answerRaw = raw.answer ?? raw.answerIndex ?? raw.correct;
    let answer = "";
    if (typeof answerRaw === "number") answer = String(answerRaw);
    else if (typeof answerRaw === "string") {
      const s = answerRaw.trim();
      if (/^[A-Fa-f]$/.test(s)) answer = String(s.toUpperCase().charCodeAt(0) - 65);
      else if (/^\d+$/.test(s)) answer = String(Number(s));
      else {
        const idx = options.findIndex((o: string) => o.toLowerCase() === s.toLowerCase());
        answer = idx >= 0 ? String(idx) : "";
      }
    }
    const ambiguous = !answer || !options[Number(answer)] || /\b(all of the above|none of the above)\b/i.test(options.join(" ")) && !body.allowAllOfTheAbove;
    const explanation = String(raw.explanation ?? "").trim();
    const existing = await get<{ id: string }>(
      "SELECT id FROM questions WHERE is_pyq=1 AND exam_id=? AND paper=? AND year=? AND stem=?",
      exam.id,
      paper.id,
      year,
      stem,
    );
    if (existing) {
      duplicates++;
      continue;
    }
    const review = ambiguous || !explanation;
    if (review) needsReview++;
    const id = uid("pyq");
    await run(
      `INSERT INTO questions(id, exam_id, paper, pool, year, shift, qno, subject, topic, difficulty, type,
        stem, options, answer, explanation, source_url, source_ref, is_pyq, needs_review, published, tags, language, created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      exam.id,
      paper.id,
      paper.pools[0] ?? "pyq",
      year,
      shift,
      raw.qno ? Number(raw.qno) : null,
      String(raw.subject ?? "General Studies"),
      String(raw.topic ?? "Unclassified"),
      ["easy", "medium", "hard"].includes(raw.difficulty) ? raw.difficulty : "medium",
      ["mcq", "truefalse", "fill", "assertion", "match", "short"].includes(raw.type) ? raw.type : "mcq",
      stem,
      toJson(options),
      answer || "0",
      explanation,
      sourceUrl,
      `Official paper · ${exam.short} ${paper.name} · ${year}${shift ? ` · ${shift}` : ""}`,
      1,
      review ? 1 : 0,
      review ? 0 : autoApprove ? 1 : 0,
      toJson(["pyq", exam.id, String(year)]),
      String(raw.language ?? "en"),
      now(),
    );
    inserted++;
  }

  if (!inserted && duplicates) throw badRequest("Every question in that paste is already imported for this paper.");
  if (!inserted) throw badRequest("No valid questions were found. Each needs a stem and at least two options.");

  return {
    inserted,
    duplicates,
    needsReview,
    published: autoApprove ? inserted - needsReview : 0,
    message: autoApprove
      ? `${inserted} questions imported. ${needsReview} need review before they can appear in a mock.`
      : `${inserted} questions imported into the review queue. Approve them to publish.`,
    sourceUrl,
    next: "Open the review queue to fix answer keys and explanations.",
  };
}

const safeArr = (v: any): any[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};
