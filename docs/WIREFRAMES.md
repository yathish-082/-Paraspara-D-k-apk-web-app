# StudyAI — wireframes (key screens)

Four screens decide whether the product works: the **dashboard** (why come
back), the **quiz player** (does it feel like the exam), the **results review**
(what do I fix) and the **planner** (what do I do today). Each wireframe lists
states, rules and the API contract the screen consumes.

Global rules: 360 px base width, 48 px minimum touch targets, one primary action
per screen, bottom nav (Home · Library · Practice · Mocks · Progress), dark mode
from the same tokens, skeletons instead of spinners, and no dead ends.

---

## S2 — Dashboard `/home`

```
┌──────────────────────────────────────────┐
│ ☰  Good evening, Arjun        🔔 3   ⚙ │
│    UPSC CSE Prelims · 118 days left      │
├──────────────────────────────────────────┤
│  TODAY                             3/5  │
│  ┌────────────────────────────────────┐  │
│  │ ▶ 25 min  Polity · Fundamental Rts │  │  primary
│  │          quiz · 12 questions       │  │
│  └────────────────────────────────────┘  │
│  ○ 10 min  Revise 18 due cards    →      │
│  ○ 15 min  Answer writing prompt  →      │
│  ○ 20 min  Mock: Polity sectional →      │
├──────────────────────────────────────────┤
│  STREAK  🔥 6 days     XP 1,240   Lvl 4  │
│  ▓▓▓▓▓▓▓░░░  weekly goal 4/6             │
├──────────────────────────────────────────┤
│  WEAK SPOTS                     see all  │
│  Economy · Inflation            41%  ⟩   │
│  Geography · Monsoon            48%  ⟩   │
│  [ Fix it — 10 questions ]               │
├──────────────────────────────────────────┤
│  RECENT                                  │
│  Polity mock · 62/100 · 3 h ago      ⟩   │
│  Flashcards · 34 reviewed · yesterday ⟩  │
├──────────────────────────────────────────┤
│  🏠 Home  📚 Library  ✎ Practice  📝 Mocks │
└──────────────────────────────────────────┘
```

**States**

| State | Behaviour |
|---|---|
| Loading | skeleton cards for plan, streak, weak spots |
| New user | “Add your first material” + “Try 5 questions” two-button empty state |
| No plan yet | one-tap “Build my plan” → onboarding step 4 |
| Server offline (APK) | cached plan + banner “Offline — showing last plan”; actions queue |
| Error | inline retry, never a blank screen |

**Rules:** plan is capped at 5 items; the first item is always the highest-value
action; weak spots need ≥ 3 attempts before appearing; “Fix it” pre-fills a
targeted quiz.

**Contract:** `GET /api/dashboard` → `{ profile, daysLeft, plan[], streak, xp,
weakTopics[], recent[] }`.

---

## S4 — Quiz player `/practice/quiz/[id]`

```
┌──────────────────────────────────────────┐
│ ←  Polity · Fundamental Rights    ⏱ 08:42│
│ ▓▓▓▓▓▓▓▓░░░░░░  7 / 20        ✕ Submit   │
├──────────────────────────────────────────┤
│ Q7  Medium · +2 / −0.66                  │
│                                          │
│ Which Article guarantees the right to    │
│ constitutional remedies?                 │
│                                          │
│  Ⓐ  Article 19                          │
│  Ⓑ  Article 32            ✓ selected     │
│  Ⓒ  Article 226                         │
│  Ⓓ  Article 21                          │
│                                          │
│  ⚑ Mark for review     ⓘ Report          │
├──────────────────────────────────────────┤
│  ◀ Previous            Clear      Next ▶ │
├──────────────────────────────────────────┤
│ 1 2 3 4 5 6 ⑦ 8 9 …    ● answered        │
│ ○ unanswered  ⚑ marked  ▸ current        │
└──────────────────────────────────────────┘
```

**States:** unanswered → answered (green dot), marked (flag), current (ring);
submit opens a confirm sheet listing unanswered/marked counts; timer warning at
5 min (colour + haptic on device); auto-submit at 0; network loss keeps answers
in local state and retries the submit.

**Rules:** one question per screen; no explanation during the test; negative
marking shown per question before answering; report is available mid-test and
creates a report record without changing the score; keyboard shortcuts on
desktop (1–4, N, P, M).

**Contract:** `GET /api/quizzes/[id]` (questions without answers),
`POST /api/attempts` `{ quizId, answers[], durationSec }` → scored attempt id.

---

## S7 — Results & review `/attempt/[id]`

```
┌──────────────────────────────────────────┐
│  RESULT                                  │
│           62 / 100                       │
│        accuracy 71% · 14 min             │
│  ┌────────────────────────────────────┐  │
│  │ Rank 12 of 48 · percentile 74      │  │
│  │ +6 vs your last Polity mock        │  │
│  └────────────────────────────────────┘  │
├──────────────────────────────────────────┤
│  CORRECT 14   WRONG 4   SKIPPED 2        │
│  Negative lost −2.64                     │
├──────────────────────────────────────────┤
│  BY TOPIC                                │
│  Fundamental Rights   ███████░ 88%       │
│  Parliament           █████░░░ 62%       │
│  Judiciary            ███░░░░░ 40%  fix  │
├──────────────────────────────────────────┤
│  REVIEW                                  │
│  Q9 ✗ Judiciary · Judicial review        │
│     Your answer B · Correct D            │
│     Why D: …                             │
│     [ Add to mistakes ]  [ Report ]      │
├──────────────────────────────────────────┤
│  [ Fix weakest topic ]   [ Retake ]      │
└──────────────────────────────────────────┘
```

**States:** percentile hidden until ≥ 5 attempts (shows “not enough attempts
yet” with explanation); guest users see the score and a sign-up prompt after
their first attempt; review items collapse to a single line and expand on tap.

**Rules:** explanations are original text; a wrong answer can be saved to the
mistake notebook in one tap; nothing is labelled PYQ unless imported as such;
“Fix weakest topic” builds a 10-question set from the weakest ≥ 3-attempt topic.

**Contract:** `GET /api/attempts/[id]` → `{ score, maxScore, accuracy, rank,
percentile, bySubject, byTopic, perQuestion[{ chosen, correct, explanation }] }`.

---

## S8 — Planner `/planner`

```
┌──────────────────────────────────────────┐
│  PLAN                          118 days   │
│  ◀ Tue 16 Dec                          ▶ │
├──────────────────────────────────────────┤
│  TODAY · 65 min planned                  │
│  ┌────────────────────────────────────┐  │
│  │ ▣ 25 min  Polity quiz (12 Q)       │  │
│  │ ▣ 15 min  18 due flashcards        │  │
│  │ ▢ 10 min  Current affairs digest   │  │
│  │ ▢ 15 min  Answer: judicial review  │  │
│  └────────────────────────────────────┘  │
│  [ Start Pomodoro 25:00 ]                │
├──────────────────────────────────────────┤
│  THIS WEEK          goal 6 · done 2      │
│  Mon ✓  Tue ●  Wed ○  Thu ○  Fri ○ …     │
├──────────────────────────────────────────┤
│  BEHIND?                                 │
│  You missed 2 items. Spread over 3 days  │
│  [ Reschedule gently ]  [ Drop backlog ] │
├──────────────────────────────────────────┤
│  ⚙ Availability: 90 min weekdays         │
└──────────────────────────────────────────┘
```

**States:** empty plan (build CTA), all-done (celebration + optional stretch
task), day off (rest day card, no guilt copy), backlog banner only when > 1 day
behind, Pomodoro overlay with pause/skip.

**Rules:** total planned time ≤ stated availability; due cards always come
before new cards; backlog is rescheduled, never stacked silently; a missed day
never breaks the streak if the weekly goal is still reachable.

**Contract:** `GET /api/plan?date=YYYY-MM-DD`, `POST /api/plan`
`{ availabilityMin, regenerate }` → items with `kind`, `minutes`, `refId`.

---

## Shared components used by all four

- `BottomNav`, `Card`, `Button`, `Chip`, `Skeleton`, `Sheet` (`src/components/ui.tsx`)
- `Sparkline`, `Bars`, `Heatmap`, `ScoreDial` (`src/components/charts.tsx`)
- Toast + inline error pattern: message, one retry, no modal dead end
- Accessibility: 4.5:1 text contrast, visible focus ring, `aria-live` for timers
  and toasts, reduced-motion honoured, all icons have text labels on key actions
