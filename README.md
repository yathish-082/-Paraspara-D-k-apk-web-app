# StudyAI → **Paraspara Dīkṣā** (Android)

A mobile-first AI study companion and mock-test platform for Indian competitive
exams: upload your material, get summaries/flashcards/quizzes, follow an
adaptive plan, sit exam-accurate mock tests, and see exactly what to fix next.

- **Web app**: Next.js 15 (App Router) + React 19 + TypeScript + Tailwind
- **Database**: SQLite via Node's built-in `node:sqlite` locally; **Turso** (serverless SQLite) in production, same SQL through one async data layer
- **Study engines**: built-in local engine (TF-IDF/BM25 summaries, cloze cards,
  six question types, rubric answer feedback). Optional hosted LLM via
  `OPENAI_API_KEY`
- **Android app**: **Paraspara Dīkṣā** — native shell around the web app, signed
  debug APK at `Paraspara-Diksha-debug.apk`
- **Live web app**: <https://yathish-ai.vercel.app> · APK install page:
  <https://yathish-ai.vercel.app/download>
- **Polyglot extras**: Java scoring microservice, C++ SM-2 core inside the APK,
  Swift iOS companion kit (source)

---

## Quick start

```powershell
cd studyai
npm install
npm run dev            # http://localhost:3000  (and http://<your-LAN-ip>:3000)
```

The database is created and seeded on the first request: `.data/studyai.db`.
Delete the `.data` folder to reseed from scratch.

**Your database, as a developer**

There is no database URL — SQLite is a single file on this laptop:

`C:\Users\VICTUS\Desktop\studyai\.data\studyai.db`

Three ways to control it:

| What | How |
|---|---|
| In the app (owner) | http://localhost:3000/admin → **People** for accounts, **Flags** for features, **Import PYQ** / **Review queue** for content |
| Terminal SQL console | `npm run db` (interactive) or `npm run db -- "SELECT * FROM users"`, `.tables`, `.schema users` |
| Graphical browser | [DB Browser for SQLite](https://sqlitebrowser.org/dl/) → open the file above (stop the server before schema edits) |

Back up by copying that one file while the server is stopped. The database is
deliberately not pushed to GitHub (it holds sessions, uploads and personal data).

**Demo accounts**

| Role | Email | Password |
|---|---|---|
| Student (male, UPSC) — **Arjun** | `demo@studyai.app` | `demo1234` |
| Student (female, APPSC G2) — **Eerakshi** | `eerakshi@studyai.app` | `demo1234` |
| Admin (content) | `admin@studyai.app` | `admin1234` |
| **Owner** (total control) | `nanduriyathiswar8246@gmail.com` | `Yathish@123E` |

The owner is a superset of admin. Sign in with the owner email and password, open
**Control** in the sidebar, and use the **People** tab to edit any account, change
roles, add accounts, reset passwords or delete accounts. The content tabs
(review queue, PYQ import, reports, flags) are shared with admin.

> The owner password is committed in `src/lib/seed/index.ts`. This repo is
> public, so anyone can read it. Before exposing the app beyond your laptop, set
> `OWNER_EMAIL` and `OWNER_PASSWORD` in `.env.local` and change the password from
> the People panel.

Other ways in: OTP login (phone, dev code `123456`), guest mode (one full
quiz), and a demo Google button. Read-only mentor links are seeded at
`/mentor/arjun-progress-7f3k` and `/mentor/eerakshi-progress-9k2p`.

**Checks**

```powershell
npm run typecheck      # clean
npm test               # 22 engine tests (vitest)
npm run smoke          # 53 checks against a running dev server
npm run build          # production build
```

---

## What is inside

| Area | Route | Notes |
|---|---|---|
| Welcome / auth | `/`, `/signin` | email+password, OTP, guest, demo SSO |
| Onboarding | `/onboarding` | exam, date, subjects, diagnostic quiz → first plan |
| Dashboard | `/home` | today's plan, due cards, streak, weak topics, quick actions |
| Library | `/library`, `/library/[id]` | PDF, DOCX, PPTX, images (OCR), text, URL, YouTube; summaries, notes, mind map, glossary, Ask-the-document, export |
| Practice | `/practice` | hub for cards, quizzes, mistakes, doubt solver |
| Flashcards | `/practice/flashcards` | SM-2 four-button queue, leech handling, TTS |
| Quizzes | `/practice/quiz`, `/practice/quiz/[id]` | six question types, verification pass, report-a-question |
| Mock tests | `/mocks`, `/mocks/[id]` | exam-pattern papers for 21 exams, negative marking, timers, palette |
| Results + review | `/attempt/[id]` | score, rank/percentile, topic breakdown, per-question review |
| Planner | `/planner` | adaptive schedule, Pomodoro sessions, backlog recovery |
| Progress | `/progress` | accuracy trends, speed vs accuracy, heatmap, weak topics, "Fix it" |
| Syllabus | `/syllabus` | topic tracker with confidence and revision state |
| Current affairs | `/current-affairs` | daily digest with quiz links |
| Answer writing | `/answer-writing` | UPSC-style prompts, rubric feedback, word limits |
| Community | `/community` | study rooms, leaderboard, question threads |
| Profile / admin | `/profile`, `/admin` | plan, settings, language, data export; admin: users, PYQ import, review queue, reports |
| Offline | `/offline` | PWA install, downloads, low-data toggles |
| Engine health | `/engine` | which services are live, what falls back, data privacy |

Design system: `src/app/globals.css` (light + dark, skeletons, 48px targets,
reduced motion, low-data mode), icons/charts hand-built in SVG.

---

## Honesty rules for questions (important)

- **PYQ means "previous year question" from an official paper. Nothing else.**
  The seeded bank of **162 questions is authored practice material**
  (`is_pyq = 0`, `published = 1`, `needs_review = 0`) and is labelled as such
  in the UI. Mock papers are labelled *practice-pattern*, not real papers.
- Official PYQs enter only through **Admin → PYQ import** with a source URL,
  year, exam and paper. Every imported question keeps its provenance.
- Questions with a missing or ambiguous answer key are stored as
  `needs_review = 1` and never shown as a scored question.
- Every question in every screen has **Report a wrong question**, which files a
  report and puts the question into the admin review queue.
- Explanations are written in original wording; no copyrighted solutions are
  copied.
- Cut-offs carry `verified: false` and render with an **INDICATIVE** badge.
  PYQ frequency shows 0 with an explanation until official papers are loaded.

---

## Android APK — Paraspara Dīkṣā

**Built artefact:** `Paraspara-Diksha-debug.apk` (≈250 KB, signed, v2/v3).

**Install on a phone:** open `/download` in the running web app (or the deployed
URL) and tap Download APK. Mirrors:
- Gofile: `https://gofile.io/d/DMJwOMMI`
- GitHub: `https://raw.githubusercontent.com/yathish-082/-Paraspara-D-k-apk-web-app/main/Paraspara-Diksha-debug.apk`

Allow installs from the browser, install, then the app opens the deployed web
app by default (`https://yathish-ai.vercel.app`).

| Property | Value |
|---|---|
| Package | `com.paraspara.diksha` |
| Label | **Paraspara Dīkṣā** |
| Icon | recreated emblem: silver ribbon ring, “Trust / Commitment / Everything”, ornate E, pen nibs, “Eerakshiyathiswar” |
| minSdk / targetSdk | 24 / 34 |
| Native ABIs | arm64-v8a, armeabi-v7a, x86_64 (`libparaspara_core.so`) |
| Signing | debug keystore (`android/debug.keystore`, password `android`) |

**Build** (Gradle-free — aapt2 → javac → d8 → NDK clang++ → zipalign → apksigner):

```powershell
npm run apk            # or: powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1
```

The script uses `%ANDROID_HOME%` build-tools 36.0.0, platform android-34, NDK
28.2.13676358 and the JDK at `%USERPROFILE%\tools\jdk21`. Output is verified
with `apksigner verify` and `aapt2 dump badging` (label + icon checked).

**Install**

```powershell
adb install -r Paraspara-Diksha-debug.apk
```

**Point it at your server.** On first launch the app tries an address based on
the device: emulator → `http://10.0.2.2:3000`, phone → `http://192.168.0.114:3000`.
If the server is not reachable it shows a native retry screen where you can type
any address (for example your laptop's Wi-Fi IP) and retry; the choice is saved.
Phone and laptop must be on the same network, and the app allows cleartext HTTP
for local development.

The shell also exposes `window.ParasparaNative` to the web layer
(`platform`, `version`, `abi`, `sm2`) backed by the C++ core.

**Regenerate the icon** (edit colours/text in the script, then rebuild):

```powershell
npm run logo           # writes android/art/logo-1024.png, mipmaps and PWA copies
npm run apk
```

To rename the app, edit `android/app/res/values/strings.xml`
(`app_name`) and rebuild; the manifest reads the label from there.

### What the APK is, and is not

It is a **native WebView shell around the StudyAI server**: file uploads,
back navigation, an unrecoverable-error screen and the JNI study core. Next.js
cannot run inside an APK, so the study data still comes from the server. For a
store release you would (a) host the server and point the APK at HTTPS, and
(b) sign with a release keystore instead of the debug one. A fully offline app
would mean rebuilding the screens natively or bundling a static export plus a
local database — a separate, larger project.

---

## Services and polyglot pieces

| Piece | Path | Run |
|---|---|---|
| Java scoring service | `services/java-scoring/ScoringService.java` | `java services/java-scoring/ScoringService.java` → `:8081` |
| C++ study core (JNI) | `android/app/cpp/native-lib.cpp` | compiled into the APK |
| Swift iOS kit | `ios/StudyAIKit` | `swift test` on macOS (source only here) |

The Java service exposes `/health`, `/sm2`, `/score`, `/mastery`. The app does
not need it — `/engine` simply reports it as healthy or fallen back to
TypeScript. The same SM-2 rule (four ratings: Again/Hard/Good/Easy) is
implemented in TypeScript, Java, C++ and Swift, with tests on the TS side and
XCTest parity checks on the Swift side.

---

## Configuration

Copy `.env.example` to `.env.local` when you need overrides:

| Variable | Meaning |
|---|---|
| `STUDYAI_DB_PATH`, `STUDYAI_DATA_DIR` | SQLite file and upload folder |
| `APP_SECRET` | session signing secret (change in production) |
| `OTP_DEV_MODE` | show the OTP in the API response (dev only) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | optional hosted LLM; otherwise the local engine is used |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | optional payment gateway; otherwise checkout is simulated |
| `JAVA_ENGINE_URL` | default `http://127.0.0.1:8081` |

Payments are sandboxed: UPI/card checkout is simulated end-to-end, no card data
is stored, and the real gateway seam is a single API route.

---

## Known limits (stated, not hidden)

- Practice questions are authored, not official PYQs, until an admin imports
  real papers. The UI says so everywhere it matters.
- Cut-offs are indicative; percentiles need at least five attempts.
- The local study engine is extractive and rule-based — useful, not magic.
  Adding `OPENAI_API_KEY` upgrades summaries/explanations without changing the UI.
- The Android APK needs the server (LAN or hosted). Debug-signed, not Play-ready.
- Swift kit is source-only on this Windows machine; there is no Xcode here.
- OCR is lightweight (pattern/heuristic extraction); heavy scanned PDFs may
  need a cloud OCR key.

## Publishing changes to GitHub

The repository is `https://github.com/yathish-082/-Paraspara-D-k-apk-web-app`.

```powershell
npm run push -- "feat: what changed"
```

`scripts/publish.ps1` stages everything that is not ignored, commits with your
message and pushes `main`. Ignored on purpose: `node_modules`, `.next`, `.data`
(the local SQLite database and uploads), `.env*` secrets, keystores and Android
build intermediates. The signed APK, emblem art, docs and all source are tracked.

Every commit can also be pushed automatically. Install the tracked hook once per
clone:

```powershell
npm run hooks
```

After that a `post-commit` hook pushes `main` to `origin` after each commit, so
GitHub never lags behind this laptop. If a push fails (offline, expired
credentials) the commit still succeeds — re-run `npm run push -- "message"` when
you are back online.
Record every release in `CHANGELOG.md` and bump the version in `package.json`
and `scripts/build-apk.ps1` together.

## Docs

- `docs/DEPLOY.md` — Vercel deployment, the APK download link, and the database
  caveat (Vercel has no persistent disk)
- `docs/ANALYSIS.md` — personas, journey, drop-offs, pain points, competitor
  gaps, success metrics
- `docs/WIREFRAMES.md` — wireframes and states for the dashboard, quiz player,
  results and planner
