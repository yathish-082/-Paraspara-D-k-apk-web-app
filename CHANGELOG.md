# Changelog

All notable changes to the StudyAI web app and the **Paraspara Dīkṣā** APK.
Newest first. The app version shown in `package.json` and the APK version
(`scripts/build-apk.ps1`) are kept in step.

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
