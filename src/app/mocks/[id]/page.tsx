"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ExamPlayer, type PlayerQuestion } from "@/components/exam-player";
import { EmptyState, PageSkeleton, ErrorNote } from "@/components/ui";
import { ArrowRight, CheckIcon, TargetIcon } from "@/components/icons";
import { useApi } from "@/lib/client";

type MockPayload = {
  mock: {
    id: string;
    exam_id: string;
    exam_name: string;
    paper: string;
    title: string;
    size: number;
    duration_min: number;
    negative: number;
    max_marks: number;
    format: "quick" | "full";
    filter: { difficulty?: string; year?: number; topic?: string; toppedUp?: number };
    created_at: string;
  };
  questions: PlayerQuestion[];
  submittedAttemptId: string | null;
};

export default function MockPlayerPage() {
  return (
    <AppShell title="Mock test" wide>
      <MockPlayer />
    </AppShell>
  );
}

function MockPlayer() {
  const { id } = useParams<{ id: string }>();
  const data = useApi<MockPayload>(`/api/mocks/${id}`);

  if (data.loading) return <PageSkeleton />;
  if (data.error) {
    return (
      <EmptyState
        icon={<TargetIcon size={24} />}
        title="This mock could not be opened"
        body={data.error}
        action={{ label: "Back to the mock centre", href: "/mocks" }}
        secondary={{ label: "Take a quick quiz instead", href: "/practice/quiz" }}
      />
    );
  }

  const { mock, questions, submittedAttemptId } = data.data!;
  const pyqCount = questions.filter((q) => q.isPyq).length;
  const toppedUp = mock.filter?.toppedUp ?? 0;

  return (
    <div className="space-y-3">
      {submittedAttemptId ? (
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-good/40 bg-good-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-good">
            <CheckIcon size={16} /> This mock was already submitted.
          </p>
          <div className="flex gap-2">
            <Link href={`/attempt/${submittedAttemptId}`} className="btn-xs btn-outline">Review it</Link>
            <Link href="/mocks" className="btn-xs btn-ghost">Choose another</Link>
          </div>
        </div>
      ) : null}

      <ExamPlayer
        mockTestId={mock.id}
        title={mock.title}
        subtitle={`${mock.exam_name} · ${mock.paper} · ${mock.format === "full" ? "full length" : "quick mock"}`}
        timerMin={mock.duration_min}
        negative={mock.negative}
        questions={questions}
        practice={false}
        startHref="/mocks"
        note={
          pyqCount === 0
            ? "Practice-pattern mock: none of these questions is an official PYQ. They are authored practice items in the real paper format."
            : `${pyqCount} official PYQ${pyqCount === 1 ? "" : "s"} and ${questions.length - pyqCount} practice question${questions.length - pyqCount === 1 ? "" : "s"}. Each badge on a question shows which it is.${toppedUp ? ` ${toppedUp} question${toppedUp === 1 ? "" : "s"} were added from matching subjects to reach this length.` : ""}`
        }
        instructions={[
          `${questions.length} questions · ${mock.duration_min} minutes`,
          mock.negative > 0 ? `Negative marking: ${mock.negative} mark per wrong answer. Unanswered scores zero.` : "No negative marking on this paper.",
          "The palette marks answered, marked-for-review and visited questions.",
          "Auto-save is on: if the network drops, reopen this mock and continue where you left off.",
          "Submit before the timer ends. At zero it submits automatically.",
        ]}
      />
    </div>
  );
}
