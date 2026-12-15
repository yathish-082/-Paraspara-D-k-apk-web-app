"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ExamPlayer, type PlayerQuestion } from "@/components/exam-player";
import { EmptyState, ErrorNote, PageSkeleton } from "@/components/ui";
import { ArrowRight, CheckIcon, CardsIcon } from "@/components/icons";
import { fmtDateTime, useApi } from "@/lib/client";

type QuizPayload = {
  quiz: { id: string; title: string; topic: string | null; mode: string; difficulty: string; timer_min: number; source: string; count: number };
  questions: PlayerQuestion[];
  attempt: { id: string; score: number; accuracy: number; submittedAt: string } | null;
};

export default function QuizPlayerPage() {
  return (
    <AppShell title="Quiz">
      <QuizPlayer />
    </AppShell>
  );
}

function QuizPlayer() {
  const { id } = useParams<{ id: string }>();
  const data = useApi<QuizPayload>(`/api/quizzes/${id}`);

  if (data.loading) return <PageSkeleton />;
  if (data.error) {
    return (
      <EmptyState
        icon={<CardsIcon size={24} />}
        title="This quiz could not be opened"
        body={data.error}
        action={{ label: "Build a new quiz", href: "/practice/quiz" }}
        secondary={{ label: "Back to practice", href: "/practice" }}
      />
    );
  }

  const { quiz, questions, attempt } = data.data!;
  const practice = quiz.mode === "practice";

  return (
    <div className="space-y-3">
      {attempt ? (
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-good/40 bg-good-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-good">
            <CheckIcon size={16} /> You scored {attempt.score}/{questions.length} on {fmtDateTime(attempt.submittedAt)} ({Math.round(attempt.accuracy)}%).
          </p>
          <Link href={`/attempt/${attempt.id}`} className="btn-xs btn-outline">
            Review that attempt <ArrowRight size={13} />
          </Link>
        </div>
      ) : null}

      <ExamPlayer
        quizId={quiz.id}
        title={quiz.title}
        subtitle={`${quiz.topic ?? "Mixed"} · ${quiz.difficulty} · ${practice ? "instant feedback" : "scored at the end"}`}
        timerMin={quiz.timer_min}
        questions={questions}
        practice={practice}
        startHref="/practice"
        note={quiz.source === "material" ? "Generated from your uploaded material. Every question is labelled Practice and checkable against the source." : "Bank questions are authored practice, not previous-year papers."}
        instructions={[
          `${questions.length} questions · ${quiz.timer_min ? `${quiz.timer_min} minutes` : "no timer"}`,
          practice ? "Answers are revealed after you check each question." : "Answers are revealed only after you submit.",
          "Mark a question for review and come back to it from the palette.",
          "Answers auto-save on this device if the connection drops.",
        ]}
      />
    </div>
  );
}
