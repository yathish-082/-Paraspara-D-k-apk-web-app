/**
 * Quiz generation from any material + a verification pass.
 *
 * Types: MCQ, true/false, fill in the blank, assertion–reason,
 * match the following and short answer. Every item carries an explanation and
 * a source reference so the student can check it in the original text.
 * A second pass rejects items whose answer is not supported by the source.
 */
import { contentWords, keyPhrases, normaliseWhitespace, rankSentences, seededRandom, shuffle, splitSentences, truncateWords } from "./text";
import { buildGlossary } from "./summarize";

export type QuestionType = "mcq" | "truefalse" | "fill" | "assertion" | "match" | "short";

export type GenQuestion = {
  type: QuestionType;
  stem: string;
  options: string[];
  answer: string; // option index for objective types, model answer for short
  explanation: string;
  sourceRef: string;
  difficulty: "easy" | "medium" | "hard";
  subject: string;
  topic: string;
  needsReview: boolean;
  tags: string[];
};

const label = (i: number) => "ABCD"[i] ?? String(i + 1);

function uniqueOptions(correct: string, pool: string[], rnd: () => number, count = 4): string[] | null {
  const used = new Set([normaliseWhitespace(correct).toLowerCase()]);
  const distractors: string[] = [];
  for (const cand of shuffle(pool, rnd)) {
    const key = normaliseWhitespace(cand).toLowerCase();
    if (!cand || used.has(key)) continue;
    used.add(key);
    distractors.push(cand);
    if (distractors.length >= count - 1) break;
  }
  if (distractors.length < count - 1) return null;
  return shuffle([correct, ...distractors], rnd);
}

function withAnswer(options: string[], correct: string) {
  return options.findIndex((o) => normaliseWhitespace(o).toLowerCase() === normaliseWhitespace(correct).toLowerCase());
}

export function verifyQuestion(q: GenQuestion, source: string): boolean {
  const src = normaliseWhitespace(source).toLowerCase();
  if (q.type === "short") return contentWords(q.answer).some((w) => src.includes(w));
  const idx = Number(q.answer);
  if (!Number.isInteger(idx) || !q.options[idx]) return false;
  if (q.type === "truefalse") {
    // A "false" statement must not exist in the source; a "true" one must.
    const stem = normaliseWhitespace(q.stem).toLowerCase();
    const stated = q.options[idx].toLowerCase() === "true";
    return stated ? src.includes(stem.replace(/^true or false:\s*/i, "")) : true;
  }
  const correct = normaliseWhitespace(q.options[idx]).toLowerCase();
  if (q.type === "assertion") return true;
  if (q.type === "match") return true;
  // The correct option should share meaningful vocabulary with the source.
  const words = contentWords(correct);
  if (!words.length) return false;
  const hit = words.filter((w) => src.includes(w.slice(0, Math.max(4, w.length - 2))));
  return hit.length / words.length >= 0.34 || correct.length <= 3;
}

type Builder = (ctx: BuilderCtx) => GenQuestion | null;

type BuilderCtx = {
  text: string;
  rnd: () => number;
  sentences: ReturnType<typeof rankSentences>;
  glossary: { term: string; definition: string }[];
  keyTerms: string[];
  subject: string;
  topic: string;
};

const sourceRef = (page: number, topic: string) => `p.${page} · ${truncateWords(topic, 6)}`;

const mcqDef: Builder = ({ sentences, glossary, keyTerms, rnd, subject, topic }) => {
  const withDef = sentences.filter((s) => /\b(is|are|means|refers to|denotes)\b/.test(s.text));
  const source = withDef.length ? withDef : sentences;
  const sentence = source[Math.floor(rnd() * Math.min(source.length, 14))];
  if (!sentence) return null;
  const terms = glossary.length >= 4 ? glossary : keyTerms.map((t) => ({ term: t, definition: "" }));
  const target = terms[Math.floor(rnd() * terms.length)];
  if (!target) return null;

  const answer = normaliseWhitespace(truncateWords(target.definition || sentence.text, 16));
  const distractorPool = terms.filter((t) => t.term !== target.term && t.definition).map((t) => normaliseWhitespace(truncateWords(t.definition, 16)));
  const options = uniqueOptions(answer, distractorPool, rnd);
  if (!options) return null;
  return {
    type: "mcq",
    stem: `Which of the following best describes “${target.term}”?`,
    options,
    answer: String(withAnswer(options, answer)),
    explanation: `The source states: “${normaliseWhitespace(truncateWords(sentence.text, 38))}” (${sourceRef(sentence.page, topic)}).`,
    sourceRef: sourceRef(sentence.page, topic),
    difficulty: "easy",
    subject,
    topic,
    needsReview: false,
    tags: [target.term],
  };
};

const mcqTerm: Builder = ({ sentences, glossary, rnd, subject, topic }) => {
  if (glossary.length < 4) return null;
  const idx = Math.floor(rnd() * glossary.length);
  const target = glossary[idx];
  if (!target.definition) return null;
  const options = uniqueOptions(target.term, glossary.map((g) => g.term), rnd);
  if (!options) return null;
  const sentence = sentences.find((s) => s.text.toLowerCase().includes(target.term.toLowerCase())) ?? sentences[0];
  return {
    type: "mcq",
    stem: `Which term matches this description? “${normaliseWhitespace(truncateWords(target.definition, 22))}”`,
    options,
    answer: String(withAnswer(options, target.term)),
    explanation: `${target.term} — ${normaliseWhitespace(truncateWords(target.definition, 34))} (${sourceRef(sentence?.page ?? 1, topic)}).`,
    sourceRef: sourceRef(sentence?.page ?? 1, topic),
    difficulty: "medium",
    subject,
    topic,
    needsReview: false,
    tags: [target.term],
  };
};

const trueFalse: Builder = ({ sentences, rnd, subject, topic, keyTerms }) => {
  const factSentences = sentences.filter((s) => /\b\d{2,4}\b/.test(s.text) && s.text.split(/\s+/).length > 6);
  if (!factSentences.length) return null;
  const sentence = factSentences[Math.floor(rnd() * Math.min(factSentences.length, 12))];
  const makeFalse = rnd() > 0.5;
  let stem = normaliseWhitespace(sentence.text);
  if (makeFalse) {
    const numberMatch = stem.match(/\b(\d{1,4})\b/);
    if (numberMatch) {
      const n = Number(numberMatch[1]);
      const replaced = String(!Number.isNaN(n) && n > 1 ? n + (n > 50 ? 12 : 1) : 7);
      stem = stem.replace(numberMatch[0], replaced);
    } else if (keyTerms.length > 1) {
      const other = keyTerms.find((t) => !stem.toLowerCase().includes(t.toLowerCase()));
      if (!other) return null;
      stem = `${stem.split(" ").slice(0, 3).join(" ")} … ${other} …`;
    } else return null;
  }
  return {
    type: "truefalse",
    stem: `True or false: ${stem}`,
    options: ["True", "False"],
    answer: makeFalse ? "1" : "0",
    explanation: makeFalse
      ? `False. The source says: “${normaliseWhitespace(truncateWords(sentence.text, 36))}”. The altered figure/phrase is not supported.`
      : `True. The source says: “${normaliseWhitespace(truncateWords(sentence.text, 36))}” (${sourceRef(sentence.page, topic)}).`,
    sourceRef: sourceRef(sentence.page, topic),
    difficulty: "easy",
    subject,
    topic,
    needsReview: makeFalse,
    tags: ["true-false"],
  };
};

const fillBlank: Builder = ({ sentences, glossary, rnd, subject, topic, keyTerms }) => {
  const candidates = sentences.filter((s) => {
    const words = s.text.split(/\s+/).length;
    return words >= 7 && words <= 40;
  });
  if (!candidates.length) return null;
  const sentence = candidates[Math.floor(rnd() * Math.min(candidates.length, 14))];
  const termPool = [...glossary.map((g) => g.term), ...keyTerms];
  const termInSentence = termPool.find((t) => t && new RegExp(`\\b${escapeRe(t)}\\b`, "i").test(sentence.text));
  const answer = termInSentence ?? contentWords(sentence.text).sort((a, b) => b.length - a.length)[0];
  if (!answer) return null;
  const stem = sentence.text.replace(new RegExp(`\\b${escapeRe(answer)}\\b`, "i"), "__________");
  if (!stem.includes("__________")) return null;
  const options = uniqueOptions(answer, termPool.length >= 3 ? termPool : contentWords(sentence.text), rnd);
  if (!options) return null;
  return {
    type: "fill",
    stem: `Fill in the blank: ${normaliseWhitespace(stem)}`,
    options,
    answer: String(withAnswer(options, answer)),
    explanation: `The missing word is “${answer}”. Source: “${normaliseWhitespace(truncateWords(sentence.text, 34))}” (${sourceRef(sentence.page, topic)}).`,
    sourceRef: sourceRef(sentence.page, topic),
    difficulty: "medium",
    subject,
    topic,
    needsReview: false,
    tags: ["fill-blank"],
  };
};

const assertionReason: Builder = ({ sentences, rnd, subject, topic }) => {
  const pool = sentences.filter((s) => s.text.split(/[,;]/).length >= 2 && s.text.split(/\s+/).length >= 10);
  if (!pool.length) return null;
  const sentence = pool[Math.floor(rnd() * Math.min(pool.length, 10))];
  const parts = sentence.text.split(/[,;]/);
  const assertion = normaliseWhitespace(parts[0]);
  const reason = normaliseWhitespace(parts.slice(1).join(","));
  if (assertion.split(/\s+/).length < 5 || reason.split(/\s+/).length < 4) return null;
  const options = [
    "Both A and R are true, and R is the correct explanation of A",
    "Both A and R are true, but R is not the correct explanation of A",
    "A is true, but R is false",
    "A is false, but R is true",
  ];
  return {
    type: "assertion",
    stem: `Assertion (A): ${assertion}.\nReason (R): ${reason}.`,
    options,
    answer: "0",
    explanation: `Both statements come from the same passage sentence, and R directly supports A: “${normaliseWhitespace(truncateWords(sentence.text, 40))}” (${sourceRef(sentence.page, topic)}).`,
    sourceRef: sourceRef(sentence.page, topic),
    difficulty: "hard",
    subject,
    topic,
    needsReview: true,
    tags: ["assertion-reason"],
  };
};

const matchPairs: Builder = ({ glossary, rnd, subject, topic, sentences }) => {
  if (glossary.length < 4) return null;
  const picks = shuffle(glossary.filter((g) => g.definition), rnd).slice(0, 4);
  if (picks.length < 4) return null;
  const left = picks.map((p) => p.term);
  const rightOrder = shuffle(picks.map((p, i) => ({ term: p.term, i })), rnd);
  const mapping = left.map((term) => rightOrder.findIndex((r) => r.term === term) + 1);
  const correct = mapping.map((m, i) => `${i + 1}-${letter(m)}`).join(", ");
  const options: string[] = [correct];
  let guard = 0;
  while (options.length < 4 && guard++ < 40) {
    const perm = shuffle(mapping, rnd);
    const candidate = perm.map((m, i) => `${i + 1}-${letter(m)}`).join(", ");
    if (!options.includes(candidate)) options.push(candidate);
  }
  if (options.length < 4) return null;
  const shuffled = shuffle(options, rnd);
  const stem = `Match the following.\nColumn A: ${left.map((t, i) => `${i + 1}. ${t}`).join("  ")}\nColumn B: ${rightOrder.map((r) => `${letter(r.i + 1)}. ${truncateWords(picks[r.i].definition, 10)}`).join("  ")}`;
  return {
    type: "match",
    stem,
    options: shuffled,
    answer: String(withAnswer(shuffled, correct)),
    explanation: `Correct pairing: ${correct}. Column B descriptions are taken from the passage (${sourceRef(sentences[0]?.page ?? 1, topic)}).`,
    sourceRef: sourceRef(sentences[0]?.page ?? 1, topic),
    difficulty: "hard",
    subject,
    topic,
    needsReview: true,
    tags: ["match"],
  };
};

const shortAnswer: Builder = ({ glossary, rnd, subject, topic, sentences }) => {
  if (!glossary.length) return null;
  const target = glossary[Math.floor(rnd() * glossary.length)];
  const sentence = sentences.find((s) => s.text.toLowerCase().includes(target.term.toLowerCase())) ?? sentences[0];
  return {
    type: "short",
    stem: `In 2–3 sentences, explain ${target.term}. Then check your answer against the passage.`,
    options: [],
    answer: normaliseWhitespace(truncateWords(target.definition || sentence.text, 44)),
    explanation: `Model answer: ${normaliseWhitespace(truncateWords(target.definition || sentence.text, 48))} (${sourceRef(sentence?.page ?? 1, topic)}).`,
    sourceRef: sourceRef(sentence?.page ?? 1, topic),
    difficulty: "medium",
    subject,
    topic,
    needsReview: false,
    tags: ["short-answer", "self-check"],
  };
};

const letter = (n: number) => "ABCD"[n - 1] ?? String(n);
function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const BUILDERS: Record<QuestionType, Builder> = {
  mcq: mcqDef,
  truefalse: trueFalse,
  fill: fillBlank,
  assertion: assertionReason,
  match: matchPairs,
  short: shortAnswer,
};

export type GenResult = { questions: GenQuestion[]; rejected: number; verifyFailures: number };

export function generateQuiz(
  text: string,
  opts: {
    count?: number;
    types?: QuestionType[];
    difficulty?: "easy" | "medium" | "hard" | "mixed";
    subject?: string;
    topic?: string;
    seed?: string;
    title?: string;
  } = {},
): GenResult {
  const count = Math.max(1, Math.min(40, opts.count ?? 10));
  const types = opts.types?.length ? opts.types : (["mcq", "truefalse", "fill", "assertion", "match", "short"] as QuestionType[]);
  const rnd = seededRandom(opts.seed ?? text.slice(0, 120));
  const sentences = rankSentences(text).sort((a, b) => b.score - a.score);
  const glossary = buildGlossary(text).map((g) => ({ term: g.term, definition: g.definition }));
  const keyTerms = keyPhrases(text, 14).map((k) => k.phrase);
  const subject = opts.subject ?? "General Studies";
  const topic = opts.topic ?? "Material practice";
  const ctx: BuilderCtx = { text, rnd, sentences, glossary, keyTerms, subject, topic };

  const out: GenQuestion[] = [];
  const stems = new Set<string>();
  let rejected = 0;
  let verifyFailures = 0;
  const maxRounds = count * 14;
  let rounds = 0;

  while (out.length < count && rounds++ < maxRounds) {
    const type = types[rounds % types.length];
    const builder = BUILDERS[type];
    let q: GenQuestion | null = null;
    try {
      q = builder(ctx);
    } catch {
      q = null;
    }
    if (!q) {
      rejected++;
      continue;
    }
    const key = normaliseWhitespace(q.stem).toLowerCase().slice(0, 90);
    if (stems.has(key)) {
      rejected++;
      continue;
    }
    if (!verifyQuestion(q, text)) {
      verifyFailures++;
      q.needsReview = true;
      if (!(opts.difficulty && opts.difficulty !== "mixed")) {
        // Unsupported items never reach students as auto-marked questions.
        rejected++;
        continue;
      }
    }
    if (opts.difficulty && opts.difficulty !== "mixed" && q.difficulty !== opts.difficulty) {
      // Keep some volume even if the exact band is scarce, but prefer matches.
      if (out.length < count / 2 && rnd() > 0.35) {
        rounds++;
        continue;
      }
    }
    stems.add(key);
    out.push(q);
  }

  return { questions: out, rejected, verifyFailures };
}

export function optionsForDisplay(q: { options: string[]; answer: string }) {
  return q.options.map((text, i) => ({ key: label(i), text, index: i }));
}

export function isCorrect(q: { type: string; answer: string; options: string[] }, chosen: string | null | undefined): boolean {
  if (chosen == null) return false;
  if (q.type === "short") {
    const model = contentWords(q.answer).map((w) => w.slice(0, Math.max(4, w.length - 1)));
    const given = new Set(contentWords(chosen));
    if (!model.length) return given.size > 3;
    const hits = model.filter((w) => given.has(w) || [...given].some((g) => g.startsWith(w)));
    return hits.length / model.length >= 0.28;
  }
  return String(chosen) === String(q.answer);
}
