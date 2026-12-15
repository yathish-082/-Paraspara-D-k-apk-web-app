/**
 * Shared question projections.
 *
 * Kept outside the route modules because Next.js only allows route files to
 * export HTTP handlers and a small set of config values.
 */

export type PublicQuestion = {
  id: string;
  type: string;
  stem: string;
  options: string[];
  subject: string;
  topic: string;
  difficulty: string;
  sourceRef: string | null;
  sourceUrl: string | null;
  isPyq: boolean;
  needsReview: boolean;
  examId: string;
  paper: string | null;
  year: number | null;
  shift: string | null;
  answer?: string;
  explanation?: string;
};

/** Strip the answer key unless the caller is allowed to see it. */
export function publicQuestion(q: any, withAnswer: boolean): PublicQuestion {
  return {
    id: q.id,
    type: q.type,
    stem: q.stem,
    options: safeArr(q.options),
    subject: q.subject,
    topic: q.topic,
    difficulty: q.difficulty,
    sourceRef: q.source_ref,
    sourceUrl: q.source_url,
    isPyq: Boolean(q.is_pyq),
    needsReview: Boolean(q.needs_review),
    examId: q.exam_id,
    paper: q.paper,
    year: q.year,
    shift: q.shift,
    ...(withAnswer ? { answer: q.answer, explanation: q.explanation } : {}),
  };
}

export const safeArr = (v: any): string[] => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
};
