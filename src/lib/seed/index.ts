/** One-time seed: exam catalogue, practice bank, current affairs, demo student. */
import { addDaysDate, all, get, now, run, today, toJson, tx, uid } from "../db";
import { CUTOFFS, EXAMS, syllabusFor } from "../exams";
import { chunkText, normaliseWhitespace, seededRandom, shuffle } from "../engine/text";
import { buildSummary, buildRevisionNotes, buildGlossary, buildMindMap, buildMnemonic, buildFormulaSheet } from "../engine/summarize";
import { generateCards } from "../engine/cards";
import { buildPlan } from "../engine/plan";
import { markAttempt } from "../engine/score";
import { hashPassword } from "../auth";
import { BANK, POOL_META } from "./questions";
import { CURRENT_AFFAIRS, DEMO_MATERIALS, TRICKS } from "./content";

export const SEED_VERSION = "studyai-seed-1";
export const DEMO_USER_ID = "usr_demo";
export const EERAKSHI_USER_ID = "usr_eerakshi";
export const ARJUN_MENTOR_TOKEN = "arjun-progress-7f3k";
export const EERAKSHI_MENTOR_TOKEN = "eerakshi-progress-9k2p";

/**
 * The owner account has total control over the app.
 * Override the credentials with OWNER_EMAIL / OWNER_PASSWORD (e.g. in .env.local)
 * before deploying anywhere public - the defaults are committed to the repo.
 */
export const OWNER_USER_ID = "usr_owner";
const OWNER_EMAIL_ENV = (process.env.OWNER_EMAIL ?? "").trim();
export const OWNER_EMAIL = (OWNER_EMAIL_ENV || "nanduriyathiswar8246@gmail.com").toLowerCase();
export const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "Yathish@123E";

export async function ensureSeed() {
  const existing = await get<{ value: string }>("SELECT value FROM seed_meta WHERE key='version'");
  if (existing?.value === SEED_VERSION) {
    await ensureOwnerAccount();
    return { seeded: false };
  }

  await tx(async () => {
    await seedFlags();
    await seedSyllabus();
    await seedQuestions();
    await seedCutoffs();
    await seedTricks();
    await seedCurrentAffairs();
    await seedDemoStudent();
    await seedEerakshi();
    await seedAdmin();
    await run("INSERT INTO seed_meta(key, value) VALUES('version', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", SEED_VERSION);
  });
  await ensureOwnerAccount();
  return { seeded: true };
}

/** Idempotent: adds the owner to an existing database without reseeding it. */
async function ensureOwnerAccount() {
  const existing = await get<{ id: string; role: string }>("SELECT id, role FROM users WHERE lower(email)=?", OWNER_EMAIL);
  if (existing) {
    if (existing.role !== "owner") await run("UPDATE users SET role='owner' WHERE id=?", existing.id);
    return;
  }
  await run(
    `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, settings, mentor_token, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    OWNER_USER_ID,
    "Yathish (Owner)",
    OWNER_EMAIL,
    null,
    hashPassword(OWNER_PASSWORD),
    "owner",
    "en",
    "pro",
    0,
    1,
    toJson({ theme: "system", fontSize: "md", reducedMotion: false, lowData: false, owner: true }),
    null,
    now(),
  );
  await run("INSERT INTO streaks(user_id, current, longest, last_active, xp) VALUES(?,?,?,?,?)", OWNER_USER_ID, 0, 0, null, 0);
}

async function seedFlags() {
  const flags: Record<string, string> = {
    pyq_import: "on",
    pyq_auto_approve: "off",
    community: "on",
    payments: "sandbox",
    offline_downloads: "on",
    answer_writing: "on",
    whatsapp_reminders: "sandbox",
    leaderboard: "on",
    ai_provider: process.env.OPENAI_API_KEY ? "openai" : "local-engine",
  };
  for (const [k, v] of Object.entries(flags)) {
    await run("INSERT INTO flags(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", k, v);
  }
}

async function seedSyllabus() {
  for (const exam of EXAMS) {
    const topics = syllabusFor(exam.id);
    for (const [i, t] of topics.entries()) {
      await run(
        `INSERT INTO syllabus_topics(id, exam_id, subject, topic, weight, pyq_count_5y, status, order_idx)
         VALUES(?,?,?,?,?,?,?,?)`,
        `syl_${exam.id}_${i}`,
        exam.id,
        t.subject,
        t.topic,
        t.weight,
        0,
        "not_started",
        i,
      );
    }
  }
}

async function seedQuestions() {
  const created = now();
  for (const [pool, rows] of Object.entries(BANK)) {
    const meta = POOL_META[pool];
    if (!meta) continue;
    for (const [i, row] of rows.entries()) {
      const [stem, options, answerIdx, subject, topic, difficulty, explanation] = row;
      await run(
        `INSERT INTO questions(id, exam_id, paper, pool, year, shift, qno, subject, topic, difficulty, type,
          stem, options, answer, explanation, source_url, source_ref, is_pyq, needs_review, published, tags, language, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        `q_${pool}_${i}`,
        meta.examId,
        meta.paper,
        pool,
        null,
        null,
        null,
        subject,
        topic,
        difficulty,
        "mcq",
        stem,
        toJson(options),
        String(answerIdx),
        explanation,
        "",
        "Practice bank · authored for Paraspara Dīkṣā",
        0,
        0,
        1,
        toJson(["practice", pool]),
        "en",
        created,
      );
    }
  }
}

async function seedCutoffs() {
  for (const [i, c] of CUTOFFS.entries()) {
    await run(
      "INSERT INTO cutoffs(id, exam_id, year, category, cutoff, vacancies, source_url, note) VALUES(?,?,?,?,?,?,?,?)",
      `cut_${i}`,
      c.examId,
      c.year,
      c.category,
      c.cutoff,
      c.vacancies,
      "",
      "INDICATIVE — replace with the official cut-off from the commission's notification before launch.",
    );
  }
}

async function seedTricks() {
  for (const [i, t] of TRICKS.entries()) {
    await run(
      "INSERT INTO tricks(id, pool, title, formula, example, tags) VALUES(?,?,?,?,?,?)",
      `trick_${i}`,
      t.pool,
      t.title,
      t.formula,
      t.example,
      toJson(t.tags),
    );
  }
}

async function seedCurrentAffairs() {
  const date = today();
  for (const [i, item] of CURRENT_AFFAIRS.entries()) {
    await run(
      "INSERT INTO current_affairs(id, date, category, headline, summary, exam_relevance, questions) VALUES(?,?,?,?,?,?,?)",
      `ca_${date}_${i}`,
      date,
      item.category,
      item.headline,
      item.summary,
      item.relevance,
      toJson(item.questions),
    );
  }
}

/* ---------------------------- demo student ---------------------------- */

async function seedDemoStudent() {
  const created = now();
  const examDate = addDaysDate(today(), 118);

  await run(
    `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, daily_ai_used, daily_ai_day, settings, mentor_token, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    DEMO_USER_ID,
    "Arjun",
    "demo@studyai.app",
    "9876543210",
    hashPassword("demo1234"),
    "student",
    "en",
    "pro",
    0,
    1,
    0,
    null,
    toJson({ theme: "system", fontSize: "md", reducedMotion: false, lowData: false, gender: "male" }),
    ARJUN_MENTOR_TOKEN,
    created,
  );

  await run("INSERT INTO streaks(user_id, current, longest, last_active, xp, weekly_goal) VALUES(?,?,?,?,?,?)", DEMO_USER_ID, 6, 11, today(), 1240, 5);

  await run(
    `INSERT INTO exam_profiles(id, user_id, exam_id, exam_name, paper, exam_date, daily_hours, language, target_year, strong_subjects, weak_subjects, level, diagnostic_score, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    "exp_demo",
    DEMO_USER_ID,
    "upsc-cse",
    "UPSC Civil Services (Prelims)",
    "gs1",
    examDate,
    4,
    "en",
    2027,
    toJson(["Polity & Governance"]),
    toJson(["Economy", "Environment & Ecology"]),
    "intermediate",
    62,
    created,
  );

  // Materials + chunks + generated study kit
  const materialIds: string[] = [];
  for (const m of DEMO_MATERIALS) {
    const id = uid("mat");
    materialIds.push(id);
    const words = m.text.trim().split(/\s+/).length;
    const summary = buildSummary(m.title, m.text);
    const notes = buildRevisionNotes(m.text);
    const glossary = buildGlossary(m.text);
    const mindmap = buildMindMap(m.title, m.text);
    const generated = {
      summary,
      notes,
      glossary,
      mindmap,
      mnemonic: buildMnemonic(m.text),
      formulas: buildFormulaSheet(m.text),
      generatedAt: created,
      engine: "local-study-engine",
    };
    await run(
      `INSERT INTO materials(id, user_id, title, kind, subject, topics, folder, status, progress, page_count, word_count, text, generated, offline, bookmarked, created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      DEMO_USER_ID,
      m.title,
      "text",
      m.subject,
      toJson([m.topic]),
      m.folder,
      "ready",
      100,
      Math.max(1, Math.ceil(words / 420)),
      words,
      m.text,
      toJson(generated),
      1,
      1,
      created,
    );
    for (const c of chunkText(m.text)) {
      await run("INSERT INTO chunks(id, material_id, idx, page, heading, text) VALUES(?,?,?,?,?,?)", uid("chk"), id, c.idx, c.page, c.heading, c.text);
    }

    // Cards from the first two materials (a realistic deck, not an overwhelming one).
    if (materialIds.length <= 2) {
      const cards = generateCards(m.text, m.title, 14, id);
      const rnd = seededRandom("due" + id);
      for (const [i, card] of cards.entries()) {
        const dueOffset = i < 6 ? -1 : i < 9 ? 0 : Math.floor(rnd() * 6) + 1;
        await run(
          `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, ease, interval_days, reps, lapses, due, state, leech, created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          uid("crd"),
          DEMO_USER_ID,
          id,
          card.front,
          card.back,
          card.type,
          toJson(card.tags),
          card.sourceRef,
          i % 5 === 0 ? 2.2 : 2.5,
          i < 6 ? 3 : i < 9 ? 1 : 0,
          i < 9 ? 2 : 0,
          i % 7 === 0 ? 2 : 0,
          addDaysDate(today(), dueOffset),
          i < 6 ? "review" : i < 9 ? "learning" : "new",
          0,
          created,
        );
      }
    }
  }

  // Attempts over the last 21 days
  const exam = { id: "upsc-cse", name: "UPSC Civil Services (Prelims)" };
  const gsPool = await all<{ id: string }>("SELECT id FROM questions WHERE pool IN ('upsc-gs1','state-psc-gk','upsc-csat','defence-gk') AND published=1");
  const pool = shuffle(gsPool.map((q) => q.id), seededRandom("demo-attempts"));
  let cursor = 0;
  const attempts: { id: string; date: string; score: number; max: number; accuracy: number }[] = [];

  for (let i = 0; i < 9; i++) {
    const daysAgo = 19 - i * 2;
    const date = addDaysDate(today(), -daysAgo);
    const size = i % 3 === 0 ? 20 : 15;
    const ids: string[] = [];
    for (let k = 0; k < size; k++) {
      ids.push(pool[(cursor++) % pool.length]);
    }
    const targetAccuracy = 0.42 + i * 0.045;
    const rnd = seededRandom("attempt" + i);
    const isMock = i % 3 === 0;
    const attemptId = uid("att");
    const quizId = uid("qz");
    const title = isMock ? `Sectional mock · ${exam.name}` : `Quiz · Mixed revision`;

    await run(
      "INSERT INTO quizzes(id, user_id, title, topic, mode, difficulty, timer_min, source, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
      quizId,
      DEMO_USER_ID,
      title,
      "Mixed revision",
      isMock ? "test" : "practice",
      "mixed",
      isMock ? 20 : 12,
      isMock ? "retest" : "material",
      `${date}T09:00:00.000Z`,
    );
    for (const [idx, qid] of ids.entries()) await run("INSERT INTO quiz_questions(quiz_id, question_id, idx) VALUES(?,?,?)", quizId, qid, idx);

    if (isMock) {
      await run(
        `INSERT INTO mock_tests(id, user_id, exam_id, exam_name, paper, title, size, duration_min, negative, max_marks, format, filter_json, question_ids, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        `mock_${attemptId}`,
        DEMO_USER_ID,
        exam.id,
        exam.name,
        "GS Paper 1",
        title,
        size,
        20,
        1 / 3,
        size,
        "quick",
        toJson({ source: "demo" }),
        toJson(ids),
        `${date}T09:00:00.000Z`,
      );
    }

    const questions = await all<any>("SELECT * FROM questions WHERE id IN (" + ids.map(() => "?").join(",") + ")", ...ids);
    const answers: Record<string, { chosen: string | null; timeMs: number; marked?: boolean }> = {};
    const byId = new Map(questions.map((q) => [q.id, q]));
    for (const qid of ids) {
      const q = byId.get(qid);
      if (!q) continue;
      const roll = rnd();
      const correctIdx = String(q.answer);
      if (roll > 0.94) {
        answers[qid] = { chosen: null, timeMs: 4000 + Math.round(rnd() * 12000) };
      } else if (roll < targetAccuracy) {
        answers[qid] = { chosen: correctIdx, timeMs: 18000 + Math.round(rnd() * 40000) };
      } else {
        const wrong = ["0", "1", "2", "3"].filter((x) => x !== correctIdx)[Math.floor(rnd() * 3)];
        answers[qid] = { chosen: wrong, timeMs: 25000 + Math.round(rnd() * 50000) };
      }
    }
    const marked = questions.map((q) => ({
      id: q.id,
      type: q.type,
      answer: String(q.answer),
      options: JSON.parse(q.options),
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
    }));
    const result = markAttempt(marked as any, answers as any, { negative: 1 / 3 });
    const startedAt = `${date}T09:00:00.000Z`;
    const submittedAt = `${date}T09:${20 + i}:00.000Z`;

    await run(
      `INSERT INTO attempts(id, user_id, kind, quiz_id, mock_test_id, exam_id, exam_name, paper, title, started_at, submitted_at,
        duration_sec, score, max_score, correct, wrong, skipped, negative, accuracy, status, answers, meta)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      attemptId,
      DEMO_USER_ID,
      isMock ? "mock" : "quiz",
      quizId,
      isMock ? `mock_${attemptId}` : null,
      exam.id,
      exam.name,
      "GS Paper 1",
      title,
      startedAt,
      submittedAt,
      isMock ? 1080 : 720,
      result.score,
      result.maxScore,
      result.correct,
      result.wrong,
      result.skipped,
      result.negative,
      result.accuracy,
      "submitted",
      toJson(answers),
      toJson({ negative: 1 / 3 }),
    );

    for (const a of result.perQuestion) {
      await run(
        `INSERT INTO attempt_answers(id, attempt_id, question_id, chosen, correct, time_ms, marked, topic, subject, difficulty)
         VALUES(?,?,?,?,?,?,?,?,?,?)`,
        uid("aa"),
        attemptId,
        a.questionId,
        a.chosen,
        a.correct ? 1 : 0,
        a.timeMs,
        a.marked ? 1 : 0,
        a.topic,
        a.subject,
        a.difficulty,
      );
    }

    // Update mastery (EMA across attempts) and draft mistakes from wrong answers.
    const grouped = new Map<string, { subject: string; topic: string; total: number; correct: number; time: number }>();
    for (const a of result.perQuestion) {
      const key = `${a.subject}::${a.topic}`;
      const g = grouped.get(key) ?? { subject: a.subject, topic: a.topic, total: 0, correct: 0, time: 0 };
      g.total++;
      if (a.correct) g.correct++;
      g.time += a.timeMs;
      grouped.set(key, g);
    }
    for (const g of grouped.values()) {
      const prev = await get<{ attempts: number; correct: number; accuracy: number; avg_time_ms: number }>(
        "SELECT * FROM topic_mastery WHERE user_id=? AND subject=? AND topic=?",
        DEMO_USER_ID,
        g.subject,
        g.topic,
      );
      const sample = (g.correct / g.total) * 100;
      const accuracy = prev ? Math.round((prev.accuracy * 0.65 + sample * 0.35) * 100) / 100 : sample;
      await run(
        `INSERT INTO topic_mastery(id, user_id, subject, topic, attempts, correct, accuracy, avg_time_ms, last_seen)
         VALUES(?,?,?,?,?,?,?,?,?)
         ON CONFLICT(user_id, subject, topic) DO UPDATE SET
           attempts = attempts + excluded.attempts,
           correct = correct + excluded.correct,
           accuracy = excluded.accuracy,
           avg_time_ms = excluded.avg_time_ms,
           last_seen = excluded.last_seen`,
        uid("tm"),
        DEMO_USER_ID,
        g.subject,
        g.topic,
        g.total,
        g.correct,
        accuracy,
        Math.round(g.time / g.total),
        submittedAt,
      );
    }

    for (const a of result.perQuestion.filter((x) => x.status === "wrong")) {
      const reason = a.timeMs < 20000 ? "silly" : a.timeMs > 70000 ? "time" : "concept";
      await run(
        "INSERT INTO mistakes(id, user_id, question_id, attempt_id, reason, note, resolved, created_at) VALUES(?,?,?,?,?,?,?,?)",
        uid("mis"),
        DEMO_USER_ID,
        a.questionId,
        attemptId,
        reason,
        null,
        0,
        submittedAt,
      );
    }

    attempts.push({ id: attemptId, date, score: result.score, max: result.maxScore, accuracy: result.accuracy });
  }

  // Study plan: yesterday (2 missed) + today..14 days
  const nodes: any[] = [];
  for (const n of await all<{ subject: string; topic: string }>(
    "SELECT subject, topic FROM syllabus_topics WHERE exam_id='upsc-cse' ORDER BY order_idx LIMIT 40",
  )) {
    const m = await get<{ accuracy: number }>(
      "SELECT accuracy FROM topic_mastery WHERE user_id=? AND subject=? AND topic=?",
      DEMO_USER_ID,
      n.subject,
      n.topic,
    );
    nodes.push({ ...n, weight: 3, mastery: m?.accuracy ?? 0 });
  }
  const weak = (await all<{ subject: string; topic: string }>(
    "SELECT subject, topic FROM topic_mastery WHERE user_id=? AND attempts >= 2 AND accuracy < 58",
    DEMO_USER_ID,
  )).map((r) => `${r.subject}::${r.topic}`);

  const planId = "plan_demo";
  await run(
    "INSERT INTO study_plans(id, user_id, exam_profile_id, start_date, exam_date, hours_per_day, version, auto_replanned, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    planId,
    DEMO_USER_ID,
    "exp_demo",
    addDaysDate(today(), -1),
    examDate,
    4,
    2,
    1,
    created,
  );

  const plan = buildPlan({
    startDate: addDaysDate(today(), -1),
    examDate,
    hoursPerDay: 4,
    nodes: nodes.map((n) => ({ ...n, weight: 3 })),
    weak,
    examName: exam.name,
  });
  for (const [i, item] of plan.items.slice(0, 60).entries()) {
    const yesterday = addDaysDate(today(), -1);
    const status = item.date === yesterday ? (i % 3 === 0 ? "done" : "missed") : "pending";
    await run(
      `INSERT INTO plan_items(id, plan_id, user_id, date, slot, kind, title, subject, topic, minutes, status, ref_id, order_idx)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid("pi"),
      planId,
      DEMO_USER_ID,
      item.date,
      item.slot,
      item.kind,
      item.title,
      item.subject,
      item.topic,
      item.minutes,
      status,
      null,
      item.orderIdx,
    );
  }

  // Study sessions for the focus-time tracker
  const rnd = seededRandom("sessions");
  for (let d = 0; d < 12; d++) {
    const date = addDaysDate(today(), -d);
    const sessions = 1 + Math.floor(rnd() * 3);
    for (let s = 0; s < sessions; s++) {
      await run(
        "INSERT INTO study_sessions(id, user_id, minutes, kind, started_at) VALUES(?,?,?,?,?)",
        uid("ss"),
        DEMO_USER_ID,
        [25, 25, 50, 45][Math.floor(rnd() * 4)],
        rnd() > 0.75 ? "revision" : "focus",
        `${date}T${String(8 + Math.floor(rnd() * 12)).padStart(2, "0")}:${String(Math.floor(rnd() * 59)).padStart(2, "0")}:00.000Z`,
      );
    }
  }

  // Community + reports + notifications
  const discussionQ = await all<{ id: string; stem: string }>("SELECT id, stem FROM questions WHERE pool='upsc-gs1' LIMIT 2");
  if (discussionQ[0]) {
    await run(
      "INSERT INTO discussions(id, question_id, user_id, author, body, status, created_at) VALUES(?,?,?,?,?,?,?)",
      uid("dis"),
      discussionQ[0].id,
      "usr_mentor",
      "Meera (mentor)",
      "Remember Article 32 is itself a fundamental right — that is why it is called the heart and soul. Compare it with Article 226, which is a constitutional right but wider in scope.",
      "visible",
      addDaysDate(today(), -2) + "T10:00:00.000Z",
    );
  }

  await run(
    "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
    uid("ntf"),
    DEMO_USER_ID,
    "Your weekly report is ready",
    "Accuracy moved from 48% to 61% over three weeks. Economy is still the weak spot.",
    "report",
    0,
    now(),
  );
  await run(
    "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
    uid("ntf"),
    DEMO_USER_ID,
    "12 flashcards are due today",
    "A 6-minute session keeps the deck warm.",
    "reminder",
    0,
    now(),
  );
  await run(
    "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
    uid("ntf"),
    DEMO_USER_ID,
    "Exam countdown: 118 days",
    "Your plan has 4 hours a day until 12 days before the exam, then a revision sprint.",
    "info",
    1,
    now(),
  );

  await run(
    "INSERT INTO subscriptions(id, user_id, plan, status, provider, amount, started_at, expires_at) VALUES(?,?,?,?,?,?,?,?)",
    uid("sub"),
    DEMO_USER_ID,
    "pro",
    "active",
    "demo",
    29900,
    created,
    addDaysDate(today(), 300) + "T00:00:00.000Z",
  );

  const reportQ = await all<{ id: string }>("SELECT id FROM questions WHERE pool='ssc-quant' LIMIT 1");
  if (reportQ[0]) {
    await run(
      "INSERT INTO reports(id, user_id, question_id, reason, detail, status, created_at) VALUES(?,?,?,?,?,?,?)",
      uid("rep"),
      DEMO_USER_ID,
      reportQ[0].id,
      "Answer seems wrong",
      "I think the correct option should be reviewed — my coaching material says otherwise.",
      "open",
      addDaysDate(today(), -1) + "T11:30:00.000Z",
    );
  }

  // A mentor-shared progress row is read through the user's mentor_token.
  void normaliseWhitespace;
}

/* ------------------------ second demo: Eerakshi ------------------------ */

async function seedEerakshi() {
  const created = now();
  const examDate = addDaysDate(today(), 74);

  await run(
    `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, daily_ai_used, daily_ai_day, settings, mentor_token, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    EERAKSHI_USER_ID,
    "Eerakshi",
    "eerakshi@studyai.app",
    "9876501234",
    hashPassword("demo1234"),
    "student",
    "en",
    "pro",
    0,
    1,
    0,
    null,
    toJson({ theme: "light", fontSize: "md", reducedMotion: false, lowData: true, gender: "female" }),
    EERAKSHI_MENTOR_TOKEN,
    created,
  );

  await run(
    "INSERT INTO streaks(user_id, current, longest, last_active, xp, weekly_goal) VALUES(?,?,?,?,?,?)",
    EERAKSHI_USER_ID,
    3,
    6,
    today(),
    520,
    4,
  );

  await run(
    `INSERT INTO exam_profiles(id, user_id, exam_id, exam_name, paper, exam_date, daily_hours, language, target_year, strong_subjects, weak_subjects, level, diagnostic_score, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    "exp_eerakshi",
    EERAKSHI_USER_ID,
    "appsc-g2",
    "APPSC Group 2 (Prelims)",
    "gs",
    examDate,
    3,
    "en",
    2027,
    toJson(["Telugu & English"]),
    toJson(["Indian Economy"]),
    "beginner",
    48,
    created,
  );

  // One fully processed note, so her library, summaries and cards are not empty.
  const m = DEMO_MATERIALS[3] ?? DEMO_MATERIALS[0];
  const materialId = uid("mat");
  const words = m.text.trim().split(/\s+/).length;
  const generated = {
    summary: buildSummary(m.title, m.text),
    notes: buildRevisionNotes(m.text),
    glossary: buildGlossary(m.text),
    mindmap: buildMindMap(m.title, m.text),
    mnemonic: buildMnemonic(m.text),
    formulas: buildFormulaSheet(m.text),
    generatedAt: created,
    engine: "local-study-engine",
  };
  await run(
    `INSERT INTO materials(id, user_id, title, kind, subject, topics, folder, status, progress, page_count, word_count, text, generated, offline, bookmarked, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    materialId,
    EERAKSHI_USER_ID,
    m.title,
    "text",
    m.subject,
    toJson([m.topic]),
    m.folder,
    "ready",
    100,
    Math.max(1, Math.ceil(words / 420)),
    words,
    m.text,
    toJson(generated),
    1,
    0,
    created,
  );
  for (const c of chunkText(m.text)) {
    await run("INSERT INTO chunks(id, material_id, idx, page, heading, text) VALUES(?,?,?,?,?,?)", uid("chk"), materialId, c.idx, c.page, c.heading, c.text);
  }

  const cards = generateCards(m.text, m.title, 12, materialId);
  const rnd = seededRandom("eerakshi-due");
  for (const [i, card] of cards.entries()) {
    const dueOffset = i < 4 ? -1 : i < 7 ? 0 : Math.floor(rnd() * 5) + 1;
    await run(
      `INSERT INTO flashcards(id, user_id, material_id, front, back, type, tags, source_ref, ease, interval_days, reps, lapses, due, state, leech, created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid("crd"),
      EERAKSHI_USER_ID,
      materialId,
      card.front,
      card.back,
      card.type,
      toJson(card.tags),
      card.sourceRef,
      2.5,
      i < 7 ? 1 : 0,
      i < 7 ? 1 : 0,
      0,
      addDaysDate(today(), dueOffset),
      i < 7 ? "learning" : "new",
      0,
      created,
    );
  }

  // A gentle seven-day plan so "today" is useful from the first login.
  const planId = "plan_eerakshi";
  await run(
    "INSERT INTO study_plans(id, user_id, exam_profile_id, start_date, exam_date, hours_per_day, version, auto_replanned, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    planId,
    EERAKSHI_USER_ID,
    "exp_eerakshi",
    today(),
    examDate,
    3,
    1,
    0,
    created,
  );

  const nodes = await all<{ subject: string; topic: string }>(
    "SELECT subject, topic FROM syllabus_topics WHERE exam_id='appsc-g2' ORDER BY order_idx LIMIT 24",
  );
  const plan = buildPlan({
    startDate: today(),
    examDate,
    hoursPerDay: 3,
    nodes: nodes.map((n) => ({ ...n, weight: 2, mastery: 0 })),
    weak: [],
    examName: "APPSC Group 2 (Prelims)",
  });
  for (const item of plan.items.slice(0, 30)) {
    await run(
      `INSERT INTO plan_items(id, plan_id, user_id, date, slot, kind, title, subject, topic, minutes, status, ref_id, order_idx)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid("pi"),
      planId,
      EERAKSHI_USER_ID,
      item.date,
      item.slot,
      item.kind,
      item.title,
      item.subject,
      item.topic,
      item.minutes,
      "pending",
      null,
      item.orderIdx,
    );
  }

  await run(
    "INSERT INTO notifications(id, user_id, title, body, kind, read, created_at) VALUES(?,?,?,?,?,?,?)",
    uid("ntf"),
    EERAKSHI_USER_ID,
    "Welcome, Eerakshi",
    "Your first plan is ready. Start with the 10-minute economy revision.",
    "info",
    0,
    now(),
  );

  await run(
    "INSERT INTO subscriptions(id, user_id, plan, status, provider, amount, started_at, expires_at) VALUES(?,?,?,?,?,?,?,?)",
    uid("sub"),
    EERAKSHI_USER_ID,
    "pro",
    "active",
    "demo",
    29900,
    created,
    addDaysDate(today(), 300) + "T00:00:00.000Z",
  );
}

async function seedAdmin() {
  await run(
    `INSERT INTO users(id, name, email, phone, password_hash, role, language, plan, is_guest, onboarded, settings, mentor_token, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    "usr_admin",
    "Paraspara Dīkṣā Admin",
    "admin@studyai.app",
    null,
    hashPassword("admin1234"),
    "admin",
    "en",
    "pro",
    0,
    1,
    "{}",
    null,
    now(),
  );
  await run("INSERT INTO streaks(user_id, current, longest, last_active, xp) VALUES(?,?,?,?,?)", "usr_admin", 0, 0, null, 0);
}
