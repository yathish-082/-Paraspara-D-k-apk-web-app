# StudyAI — product analysis

*Working analysis written before the build, kept current. Numbers marked
“assumption” are planning estimates to be replaced with real analytics once a
cohort exists; nothing here is presented as measured fact.*

## 1. Who this is for

| Persona | Context | Job to be done | What breaks today |
|---|---|---|---|
| **Arjun, 24** — UPSC repeater, 2nd attempt | 8–10 h/day, phone-first, already owns 6 PDFs per subject, 40 GB of coaching videos | “Tell me what to study today and prove I am improving.” | Too many sources; no single queue; mock scores plateau; can't tell which topic is actually weak |
| **Sneha, 21** — state PSC + degree exams | 3–4 h/day around college, shared Wi-Fi, data-sensitive | “Turn my college notes into questions I can revise on the bus.” | Notes are passive; making flashcards by hand is slow; apps assume unlimited data |
| **Vikram, 30** — CAPF/CDS, working | 1–2 h/day, irregular, exam in 90 days | “Squeeze a useful session into 25 minutes, including a mock.” | Schedules assume daily study; missed days create guilt and abandonment |
| **Meera, 19** — SSC/RRB first attempt | ₹0 budget, entry-level Android, low data | “Free practice that looks like the real paper.” | Free tiers hide papers behind paywalls; interfaces are desktop-first and heavy |
| **Admin / mentor** (secondary) | Coaching centre or parent | “See progress without taking over the student's phone.” | No read-only view; sharing screenshots is the norm |

Design consequences baked into the build: phone-first layout, 48 px targets,
offline-friendly PWA, low-data mode, free tier that includes full mocks,
read-only mentor link, and an admin review queue for question quality.

## 2. Journey and where people drop off

```
Discover ──► Install/open ──► Sign up ──► Onboarding ──► First value ──► Habit ──► Mock ──► Pay
   │             │               │             │              │             │         │        │
  ads         APK size        OTP fail      long form      empty library   day 3    score    ₹ wall
```

| Stage | Typical drop-off (assumption) | Cause | Countermeasure in product |
|---|---|---|---|
| Install → first open | 15–25% | APK/web weight, unclear promise | ~250 KB APK shell, <3 s first load on 4G, one-line promise on welcome screen |
| Sign-up | 20–30% | Password + OTP friction | Email+password, OTP with dev code, guest mode with a real quiz |
| Onboarding | 25–35% | 10-field exam form | 4 steps: exam → date → subjects → 5-question diagnostic; skip allowed, resume later |
| Onboarding → first value | 30–40% | Empty dashboard, nothing uploaded | Seed demo content + “try a 5-question quiz now” + sample paper |
| Day 1 → Day 3 | 40–50% | No reason to return | Daily plan with 3 items, streak, due-card badge, notification |
| Day 7 → first mock | 30% | Fear of a bad score | “Practice-pattern” mocks, unscored diagnostic option, low-stakes daily quiz |
| Mock → paying | 2–5% | Price shock, unclear value | Free: full mocks + 1 upload/day; Pro: unlimited uploads, answer-writing, analytics depth |

## 3. Top 10 pain points (and the answer shipped)

1. **“I don't know what to study today.”** → `/planner` builds a day plan from
   exam date, weak topics, due cards and backlog; a missed day redistributes
   instead of piling up.
2. **“My notes are passive.”** → `/library` turns PDFs/DOCX/PPTX/images/URLs/
   YouTube into summary, notes, mind map, glossary, flashcards and quizzes.
3. **“I can't tell why my score is stuck.”** → `/progress` shows topic and
   difficulty accuracy, speed vs accuracy, negative-marking loss, and a
   **Fix it** action that builds a targeted set.
4. **“Mock tests don't feel like the real paper.”** → exam-pattern player:
   section order, per-section timers, negative marking, palette, mark-for-review,
   submit guard, review with explanations.
5. **“Flashcards are a chore to make.”** → auto-generated cloze/definition
   cards with verification; SM-2 queue with four ratings and leech handling.
6. **“I forget what I revised.”** → spaced repetition + retention estimate +
   “due today” badge across the app.
7. **“I can't write a good answer.”** → `/answer-writing` prompts with word
   limits, directive words, rubric feedback and model structure.
8. **“I run out of data.”** → low-data mode (no images/prefetch), download
   packs, cache controls, ~250 KB shell.
9. **“I don't trust the questions.”** → every question is labelled authored vs
   official PYQ, has a report button, and ambiguous keys go to `needs_review`.
10. **“I study alone.”** → study rooms, leaderboard, question threads, and a
    read-only mentor link.

## 4. What competitors leave open

| Competitor type | Strength | Gap StudyAI targets |
|---|---|---|
| Video-first platforms (Unacademy, PW) | Content volume, live classes | Passive watching; no personal queue; heavy data |
| Test-series platforms (Testbook, Adda247) | Paper volume, real PYQs | Practice is isolated from your own notes; analytics rarely suggest the next action |
| Flashcard apps (Anki, Quizlet) | Spaced repetition | Manual card creation; no exam context, no mock tests |
| Chatbots (ChatGPT et al.) | Explanation quality | No plan, no SRS, no exam-accurate scoring, no progress memory |
| Coaching apps | Mentorship | Closed ecosystems, price, no self-owned material |

Positioning: **your material + exam-accurate practice + an honest daily plan**,
with analytics that end in an action, not a chart.

## 5. Success metrics

**North star:** weekly *effective* study actions per active student (quizzes
submitted + cards reviewed + answers written), weighted by completion.

| Layer | Metric | Target (first 90 days) |
|---|---|---|
| Acquisition | install → first session | ≥ 70% |
| Activation | onboarding complete + one study action in 24 h | ≥ 45% |
| Retention | D7 / D30 | ≥ 25% / ≥ 12% |
| Habit | median sessions per active week | ≥ 4 |
| Learning | accuracy gain over 4 weeks on weak topics | +8 pts |
| Monetisation | free → Pro within 30 days | 3–5% |
| Quality | reported-question rate | < 1 per 100 served |
| Trust | share of served questions that are official PYQ | shown honestly, 0% until imported |
| Performance | first load on 4G (p75) | < 3 s |
| Accessibility | WCAG 2.2 AA audit issues | 0 blocking |

Guardrails: no invented question may be labelled PYQ (hard rule in the schema
and the UI), cut-offs stay marked indicative, and no dark-pattern paywall on
mock access.

## 6. Scope decisions

- **In:** the 21-exam catalogue, uploads → study assets, SRS, six question
  types, mock player, planner, analytics, answer writing, community, admin, PWA,
  Android APK, payments sandbox.
- **Out for now:** live classes, human evaluation at scale, real payment
  gateway credentials, Play Store release signing, native iOS binary.
- **Why the local engine:** no LLM key available. A deterministic extractive
  engine keeps every screen usable and testable; `OPENAI_API_KEY` upgrades
  quality without changing contracts.
