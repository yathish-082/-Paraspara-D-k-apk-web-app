# Changelog

All notable changes to the StudyAI web app and the **Paraspara Dīkṣā** APK.
Newest first. The app version shown in `package.json` and the APK version
(`scripts/build-apk.ps1`) are kept in step.

## 1.5.0 — 2026-12-15

Navy + white identity, more dynamic UI.

**Changed**
- Web app palette is now navy blue and white (light and dark themes), with a
  cobalt accent and the same AA contrast.
- APK shell matches: navy window, bars and panels, white text and accents.
- Home hero is a navy gradient with layered shapes and an entrance animation;
  subject cards use per-subject colour gradients; the accuracy card pairs the
  sparkline with a progress ring.

## 1.4.0 — 2026-12-15

Permanent database.

**Changed**
- `src/lib/db.ts` is now async with two drivers: local `node:sqlite` (unchanged
  file database) and **Turso/libSQL** when `TURSO_DATABASE_URL` is set. Same SQL.
- Every database call site (~400 across 30 files) now awaits, including seeding,
  auth, planning, attempts and admin actions.
- Vercel uses Turso through the Marketplace, so sessions, accounts and study data
  survive instance restarts and redeploys. The "Please sign in to continue" popup
  caused by the old ephemeral `/tmp` database is gone.
- `scripts/migrate-to-turso.mjs` (`npm run db:push`) mirrors the local SQLite data
  into Turso; 1,787 rows across 32 tables were copied and verified.

**Verified**
- typecheck clean · 22/22 engine tests · 55/55 smoke checks against the live
  deployment · a session cookie still authenticates after a full server restart.

## 1.3.1 — 2026-12-15

**Fixed**
- The app could open and immediately close: when the biometric prompt failed
  or was cancelled, the lock sent the app to the background. App lock is now
  **off by default**, opt-in from Profile → Android app, and every prompt error
  fails open with a message instead of closing the app.
- Refreshed APK mirror: `https://gofile.io/d/DMJwOMMI`.

## 1.3.0 — 2026-12-15

Native app features in the APK shell (v1.3.0, version code 6).

**Added**
- **Offline caching** — when a page fails to load, the shell retries the copy WebView
  already cached before showing the retry screen; cache-first mode when offline.
- **Read aloud** — text-to-speech for notes: a native "Read aloud" pill reads the
  visible page through Android TTS, and toggles to "Stop reading".
- **Share** — native share sheet for the current page (title + URL).
- **App lock** — fingerprint/face/PIN lock when the app reopens after 30 seconds
  (Android 10+ with a secure lock screen), with a toggle in Profile → Android app.
- JS bridge additions: `speak`, `stopSpeak`, `share`, `isAppLockEnabled`,
  `canAppLock`, `setAppLock`.
- APK mirrors refreshed on Gofile (`https://gofile.io/d/ox1aDqEH`).

## 1.2.0 — 2026-12-15

Rebrand + new home for the APK/web app. (The APK shell itself is unchanged at 1.1.2.)

**Changed**
- The whole app is now **Paraspara Dīkṣā** with the emblem logo: the StudyAI name
  and sparkle mark are gone from headers, navigation, page titles, the PWA manifest,
  metadata and the seeded content in the database.
- New `BrandMark` component used by every header (sidebar, mobile bar, landing,
  sign-in, mentor view, download page).
- Home redesigned mobile-first: exam "mission" card (days left, streak, accuracy,
  continue), a subjects rail with chapter progress and **Start Chapter**, practice
  shortcuts, today's plan and analytics.
- Bottom tabs now follow the reference layout: **Home · Subjects · Practice · Mocks · Library**
  (Progress moved to the menu).
- Primary colour refreshed from indigo to a confident blue; dark theme updated to match.

## 1.1.2 — 2026-12-15

Native file downloads.

**Added**
- The APK now handles downloads from the web app (PDF/CSV/JSON exports and file
  links) through Android's DownloadManager, with the session cookie attached, so
  exported files land in the phone's Downloads and can be opened.
- APK mirrors on Gofile for easy phone downloads.

## 1.1.1 — 2026-12-15

APK points at the deployed web app.

**Fixed**
- Real phones now open `https://yathish-ai.vercel.app` by default instead of the
  laptop's LAN address (which timed out on mobile data). The emulator keeps `10.0.2.2`.
- Installs that saved the old LAN address are migrated to the new default once;
  a URL typed later is kept.
- The "server not reachable" retry panel no longer disappears: a failed load also
  fires `onPageFinished`, which used to hide it and leave the raw browser error page.
- Typing a bare host in the retry field now picks `https://` for public hosts and
  `http://` for IP addresses / host:port.

## 1.1.0 — 2026-12-15

Owner-level control.

**New**
- `owner` role: a superset of admin, with the People & access panel.
- Owner account (seeded idempotently, no reseed needed): `nanduriyathiswar8246@gmail.com`.
  Credentials can be changed without code via `OWNER_EMAIL` / `OWNER_PASSWORD`.
- Admin panel gains a **People** tab: search every account, edit name/email/plan/role,
  add accounts, reset passwords (signs out their sessions), delete accounts.
- Server guards: only the owner can manage people, the last owner cannot be demoted,
  owner accounts cannot be deleted, and you cannot delete your own account.
- `npm run db` SQL console (`scripts/db.mjs`) to query and edit the local SQLite file
  from the terminal, with `.tables` and `.schema` helpers.
- `/download` page (public) that serves the signed APK at `/Paraspara-Diksha.apk`,
  with install steps and a GitHub mirror; `npm run apk` keeps the copy fresh.
- `vercel.json` and `docs/DEPLOY.md` for deploying the web app to Vercel
  (`yathish-ai.vercel.app`), including the SQLite persistence caveat.

**Changed**
- `requireAdmin` now accepts owner as well as admin.
- Admin/Control link is shown to both admin and owner accounts.

## 1.0.0 — 2026-12-15

First public snapshot of the complete build.

**App**
- Uploads → summaries, notes, mind maps, glossary, Ask-the-document, export
- SM-2 flashcards (four ratings, leech handling), six quiz types, verification pass
- Adaptive planner + Pomodoro, syllabus tracker, current affairs, answer writing
- Analytics with weak-topic "Fix it", mistakes notebook, streaks/XP/leaderboard
- Mock Test Centre for 21 exams with exam-pattern player, negative marking, review
- Community study rooms/threads, read-only mentor links, PWA + low-data mode
- Admin: users, question bank, PYQ import with source URL, review queue, reports, flags

**Demo accounts**
- **Arjun** (male, UPSC) — `demo@studyai.app` / `demo1234`
- **Eerakshi** (female, APPSC Group 2) — `eerakshi@studyai.app` / `demo1234`
- Admin — `admin@studyai.app` / `admin1234`
- Mentor links: `/mentor/arjun-progress-7f3k`, `/mentor/eerakshi-progress-9k2p`

**Android**
- `Paraspara-Diksha-debug.apk`, label **Paraspara Dīkṣā**, emblem launcher icon
- WebView shell with file uploads, retry screen, saved server URL
- C++ SM-2/scoring core (arm64-v8a, armeabi-v7a, x86_64) + Java fallback
- Gradle-free build via aapt2 → javac → d8 → NDK → zipalign → apksigner

**Services**
- Java scoring microservice (`services/java-scoring`, port 8081)
- Swift iOS companion kit (`ios/StudyAIKit`, source only)

**Verification**
- `npm run typecheck`, `npm test` (22), `npm run smoke` (46), `npm run build`, `npm run apk`
