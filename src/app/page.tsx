import Link from "next/link";
import {
  SparklesIcon, UploadIcon, CardsIcon, TargetIcon, ChartIcon, CalendarIcon, BoltIcon, ShieldIcon,
  CheckIcon, ArrowRight, OfflineIcon, LanguagesIcon, UsersIcon, DownloadIcon,
} from "@/components/icons";

const features = [
  { icon: UploadIcon, title: "Upload anything", body: "PDF, DOCX, PPT, a photo of handwritten notes, a web page, a YouTube lecture transcript — or just paste text." },
  { icon: SparklesIcon, title: "A study kit in seconds", body: "One-line summary, revision notes, glossary, mind map, mnemonics and flashcards — every line traceable to the page it came from." },
  { icon: CardsIcon, title: "Cards that come back at the right time", body: "SM-2 spaced repetition catches leeches automatically. Four buttons, no guilt, about 6 minutes a day." },
  { icon: CalendarIcon, title: "A plan that fits your date", body: "Tell StudyAI the exam and the date. It schedules study, revision and tests — and re-plans when you miss a day." },
  { icon: TargetIcon, title: "Mocks in the real pattern", body: "Exam-accurate timers, negative marking, question palette, mark-for-review and a full solution review afterwards." },
  { icon: ChartIcon, title: "Fix the weak topic, not the whole subject", body: "Accuracy, speed and topic mastery. One tap turns a weak topic into a ten-question drill and a set of cards." },
];

const exams = ["UPSC CSE", "APPSC G1/G2", "TGPSC", "TNPSC", "KPSC", "SSC CGL/CHSL", "RRB NTPC", "NDA", "CDS", "CAPF"];

const promises = [
  { title: "No fake PYQs, ever", body: "Only official papers are labelled previous-year questions. The practice bank says Practice on every card. No exceptions." },
  { title: "Answers you can check", body: "Summaries, cards and quizzes cite the page and chapter. If the answer is not in your source, the app says so instead of inventing one." },
  { title: "Built for a ₹8,000 phone", body: "First load under 3 seconds on 4G, low-data mode, offline downloads, dark mode, 48px touch targets and WCAG 2.2 AA contrast." },
];

export default function WelcomePage() {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="container-app flex h-16 items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-brand-ink">
            <SparklesIcon size={19} />
          </span>
          <span className="font-display text-lg font-bold">StudyAI</span>
          <nav className="ml-auto flex items-center gap-2">
            <a href="/Paraspara-Diksha.apk" download="Paraspara-Diksha.apk" className="btn-ghost btn-sm hidden sm:inline-flex">
              <DownloadIcon size={15} /> Android app
            </a>
            <Link href="/signin" className="btn-ghost btn-sm">Sign in</Link>
            <Link href="/signin?mode=signup" className="btn-primary btn-sm">
              Start free <ArrowRight size={16} />
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="container-app grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div>
            <span className="chip chip-accent mb-4">
              <BoltIcon size={14} /> Built for the 2027 attempt
            </span>
            <h1 className="font-display text-[2.1rem] font-bold leading-[1.1] tracking-tight sm:text-[2.8rem]">
              Your syllabus. Your exam date.{" "}
              <span className="text-brand">A plan that actually fits.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[1.0625rem] leading-7 text-ink2">
              StudyAI turns your own notes into summaries, flashcards and exam-pattern mock tests — then schedules
              the next 100 days so you always know what to open today. No clutter, no fake PYQs, no 40-minute videos.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/signin?mode=signup" className="btn-primary">
                Create a free account <ArrowRight size={17} />
              </Link>
              <Link href="/signin?demo=1" className="btn-outline">
                Open the demo student
              </Link>
              <a href="/Paraspara-Diksha.apk" download="Paraspara-Diksha.apk" className="btn-ghost">
                <DownloadIcon size={16} /> Get the Android app
              </a>
            </div>
            <p className="mt-3 text-xs text-ink3">
              Free plan: 12 AI actions a day, unlimited practice, two mocks a week. No card needed.
            </p>

            <div className="mt-7 grid grid-cols-3 gap-3">
              {[
                ["6", "study formats"],
                ["21", "exams supported"],
                ["48px", "touch targets"],
              ].map(([value, label]) => (
                <div key={label} className="card-flat px-3 py-2.5">
                  <div className="font-display text-xl font-bold text-brand">{value}</div>
                  <div className="text-[0.6875rem] font-semibold uppercase tracking-wide text-ink3">{label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 -z-10 rounded-[36px] bg-gradient-to-br from-brand/15 via-accent/10 to-transparent blur-2xl" aria-hidden="true" />
            <div className="card overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <div className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink3">Today · Friday</div>
                  <div className="font-display text-base font-bold">Arjun, 4h planned</div>
                </div>
                <span className="chip chip-accent">118 days left</span>
              </div>
              <div className="space-y-3 p-4">
                <div className="rounded-xl border border-brand/30 bg-brand-soft p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="badge bg-brand text-white">NEXT</span>
                    <span className="text-xs font-semibold text-brand">25 min</span>
                  </div>
                  <p className="mt-1.5 font-display text-[1.05rem] font-bold text-ink">Study: Inflation, monetary policy & RBI</p>
                  <p className="mt-0.5 text-xs text-ink2">Economy · weak topic · accuracy 41%</p>
                  <div className="mt-2.5 flex gap-2">
                    <span className="btn-xs btn-primary">Start session</span>
                    <span className="btn-xs btn-outline">Fix it</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="card-quiet p-3">
                    <div className="stat-label">Flashcards due</div>
                    <div className="font-display text-xl font-bold">18</div>
                    <div className="text-[0.6875rem] text-ink3">6-min session</div>
                  </div>
                  <div className="card-quiet p-3">
                    <div className="stat-label">Streak</div>
                    <div className="font-display text-xl font-bold">6 days</div>
                    <div className="text-[0.6875rem] text-ink3">1,240 XP</div>
                  </div>
                </div>
                <div className="rounded-xl border border-line p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink2">
                    <span>Accuracy · last 4 weeks</span>
                    <span className="text-good">+13 pts</span>
                  </div>
                  <svg viewBox="0 0 320 56" className="h-14 w-full" aria-hidden="true">
                    <path d="M4 46 L50 42 L96 44 L142 33 L188 29 L234 21 L280 18 L314 12" fill="none" stroke="rgb(67 56 202)" strokeWidth="3" strokeLinecap="round" />
                    <path d="M4 46 L50 42 L96 44 L142 33 L188 29 L234 21 L280 18 L314 12 L314 52 L4 52 Z" fill="rgb(67 56 202 / .12)" />
                  </svg>
                </div>
              </div>
            </div>
            <p className="mt-2 text-center text-[0.6875rem] text-ink3">Demo data from the seeded student account.</p>
          </div>
        </section>

        <section className="border-y border-line bg-surface">
          <div className="container-app py-8">
            <p className="text-center text-[0.75rem] font-bold uppercase tracking-widest text-ink3">Exams covered</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {exams.map((e) => (
                <span key={e} className="chip">{e}</span>
              ))}
              <span className="chip">+ more state PSCs</span>
            </div>
          </div>
        </section>

        <section className="container-app py-12">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Everything between “I have notes” and “I am ready”</h2>
            <p className="mt-2 text-ink2">Six tools that share one source of truth: your syllabus and your mistakes.</p>
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="card p-5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-3 font-display text-[1.05rem] font-bold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink2">{f.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-surface2/60">
          <div className="container-app py-12">
            <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <span className="chip mb-3"><ShieldIcon size={14} /> Radical honesty</span>
                <h2 className="font-display text-2xl font-bold sm:text-3xl">The three promises we do not break</h2>
                <p className="mt-2 text-ink2">
                  Exam prep is already noisy. A study app should be the one place that never lies to you about what a
                  question is, where an answer came from, or how much it costs.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="chip"><OfflineIcon size={14} /> Works offline</span>
                  <span className="chip"><LanguagesIcon size={14} /> 10 languages</span>
                  <span className="chip"><UsersIcon size={14} /> Mentor link</span>
                </div>
              </div>
              <div className="space-y-3">
                {promises.map((p, i) => (
                  <div key={p.title} className="card flex gap-3 p-4">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-good-soft text-good">
                      <CheckIcon size={17} />
                    </span>
                    <div>
                      <h3 className="font-display text-[1rem] font-bold">{i + 1}. {p.title}</h3>
                      <p className="mt-0.5 text-sm text-ink2">{p.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="container-app py-12">
          <div className="card overflow-hidden bg-brand p-6 text-brand-ink sm:p-9">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-bold sm:text-3xl">Start with the exam you are actually writing.</h2>
                <p className="mt-1.5 text-sm opacity-90">
                  Ten-minute set-up. A diagnostic test sets your starting level, then the plan does the counting.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/signin?mode=signup" className="btn bg-white text-brand hover:bg-white/90">
                  Create free account
                </Link>
                <Link href="/signin?demo=1" className="btn border border-white/40 text-white hover:bg-white/10">
                  Explore demo
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="container-app flex flex-wrap items-center justify-between gap-3 py-6 text-xs text-ink3">
          <p>© {new Date().getFullYear()} StudyAI. Built for Indian aspirants. Not affiliated with any commission.</p>
          <div className="flex flex-wrap gap-4">
            <Link href="/signin" className="hover:text-ink">Sign in</Link>
            <Link href="/offline" className="hover:text-ink">Offline help</Link>
            <Link href="/engine" className="hover:text-ink">Engine status</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
