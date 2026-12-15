/**
 * End-to-end smoke test for the running dev server (http://localhost:3000).
 * Signs in as the demo student, then exercises every read endpoint the phone
 * screens use, plus Ask-the-document and answer-writing.
 *
 *   node scripts/smoke.mjs
 */
const BASE = process.env.SMOKE_BASE ?? "http://localhost:3000";

let cookie = "";
let pass = 0;
let fail = 0;
const problems = [];

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html page */ }
  return { status: res.status, text, json };
}

async function check(name, method, path, body, expect = 200) {
  try {
    const r = await call(method, path, body);
    if (r.status === expect) {
      pass++;
      console.log(`ok   ${name}  (${r.status})`);
    } else {
      fail++;
      problems.push(`${name} -> ${r.status}: ${r.text.slice(0, 160).replace(/\s+/g, " ")}`);
      console.log(`FAIL ${name}  (${r.status})`);
    }
    return r;
  } catch (err) {
    fail++;
    problems.push(`${name} -> ${err.message}`);
    console.log(`FAIL ${name}  (${err.message})`);
    return null;
  }
}

// --- pages render server-side -------------------------------------------------
for (const page of ["/", "/signin", "/download", "/home", "/library", "/practice", "/mocks", "/planner", "/progress",
  "/profile", "/admin", "/current-affairs", "/syllabus", "/answer-writing", "/community", "/offline", "/engine",
  "/mentor/arjun-progress-7f3k", "/mentor/eerakshi-progress-9k2p"]) {
  await check(`page ${page}`, "GET", page);
}
await check("apk file served", "HEAD", "/Paraspara-Diksha.apk");

// --- auth ---------------------------------------------------------------------
const login = await check("login demo", "POST", "/api/auth/login", { email: "demo@studyai.app", password: "demo1234" });
if (!login?.json?.user) {
  console.error("No session cookie from login; stopping.");
  process.exit(1);
}

// --- student screens' data ----------------------------------------------------
const reads = [
  "/api/auth/me", "/api/dashboard", "/api/materials", "/api/mocks", "/api/flashcards", "/api/plan",
  "/api/analytics", "/api/syllabus", "/api/mistakes", "/api/current-affairs", "/api/community?mode=hub",
  "/api/community?mode=leaderboard", "/api/notifications", "/api/settings", "/api/subscription", "/api/engine/health",
];
for (const path of reads) await check(`GET ${path}`, "GET", path);

// --- AI study helpers ---------------------------------------------------------
await check("ask the document", "POST", "/api/ask", { question: "What is osmosis and how does water potential drive it?" });
await check("answer writing", "POST", "/api/answer-writing", {
  text: "Osmosis is the movement of water across a semi-permeable membrane from a region of higher water potential to lower water potential. It is passive, needs no ATP, and drives turgor in plants.",
  promptId: "upsc-gs3-osmosis",
  subject: "General Science",
  topic: "Osmosis",
  directive: "explain",
  limitWords: 120,
  marks: 10,
  prompt: "Explain osmosis with one example.",
  keywords: ["water potential", "semi-permeable", "passive transport"],
});

// --- admin surface (same session must be refused) -----------------------------
await check("admin blocked for student", "GET", "/api/admin", undefined, 403);

// --- second demo persona (female) --------------------------------------------
await check("login eerakshi", "POST", "/api/auth/login", { email: "eerakshi@studyai.app", password: "demo1234" });
await check("eerakshi dashboard", "GET", "/api/dashboard");
await check("eerakshi plan", "GET", "/api/plan");
await check("eerakshi materials", "GET", "/api/materials");

// --- admin login --------------------------------------------------------------
await check("login admin", "POST", "/api/auth/login", { email: "admin@studyai.app", password: "admin1234" });
await check("GET /api/admin", "GET", "/api/admin");

// --- owner: total control -----------------------------------------------------
await check("login owner", "POST", "/api/auth/login", { email: "nanduriyathiswar8246@gmail.com", password: "Yathish@123E" });
const ownerPanel = await call("GET", "/api/admin");
if (ownerPanel.json?.owner === true && Array.isArray(ownerPanel.json?.people) && ownerPanel.json.people.length > 0) {
  pass++;
  console.log(`ok   owner panel (${ownerPanel.json.people.length} people)`);
} else {
  fail++;
  problems.push(`owner panel -> owner=${ownerPanel.json?.owner} people=${ownerPanel.json?.people?.length}`);
  console.log("FAIL owner panel");
}
const tempEmail = `smoke.temp.${Date.now()}@studyai.app`;
const created = await check("owner creates account", "POST", "/api/admin", {
  action: "create-user", name: "Smoke Temp", email: tempEmail, password: "smoketest123", role: "student",
});
const tempId = created?.json?.id;
if (tempId) {
  await check("owner edits account", "POST", "/api/admin", { action: "save-user", id: tempId, name: "Smoke Temp 2", role: "admin", plan: "pro" });
  await check("owner resets password", "POST", "/api/admin", { action: "reset-password", id: tempId, password: "newpass1234" });
  await check("owner deletes account", "POST", "/api/admin", { action: "delete-user", id: tempId });
  await check("deleted account is gone", "POST", "/api/admin", { action: "save-user", id: tempId, name: "x" }, 400);
} else {
  fail++;
  problems.push("owner create-account did not return an id");
}

// --- logged-out guard ---------------------------------------------------------
await check("logout", "POST", "/api/auth/logout");
await check("dashboard blocked when logged out", "GET", "/api/dashboard", undefined, 401);

console.log(`\n${pass} passed, ${fail} failed`);
if (problems.length) {
  console.log("\nProblems:");
  for (const p of problems) console.log(" - " + p);
}
process.exit(fail ? 1 : 0);
