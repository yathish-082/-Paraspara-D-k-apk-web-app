/**
 * "Ask the document" and the AI doubt solver.
 *
 * Answers are grounded in the student's own chunks (BM25 retrieval) and always
 * carry page references. When nothing matches, it says so instead of guessing.
 */
import { bm25, contentWords, normaliseWhitespace, splitSentences, truncateWords, type IndexedChunk } from "./text";

export type Source = { page: number; heading: string; quote: string; chunkId: string };

export function answerFromMaterial(question: string, chunks: IndexedChunk[]): {
  answer: string;
  sources: Source[];
  confidence: "high" | "medium" | "low";
  mode: "grounded" | "no-match";
} {
  const hits = bm25(question, chunks, 4);
  if (!hits.length) {
    return {
      answer:
        "I could not find this in this material. The answer is not in the pages you uploaded, so I will not guess. Try rephrasing with a term from the chapter, or upload the chapter that covers it.",
      sources: [],
      confidence: "low",
      mode: "no-match",
    };
  }

  const qTerms = [...new Set(contentWords(question))];
  const picked: Source[] = [];
  const lines: string[] = [];

  for (const { chunk } of hits.slice(0, 3)) {
    const sentences = splitSentences(chunk.text);
    const scored = sentences
      .map((s) => {
        const lower = s.toLowerCase();
        const overlap = qTerms.filter((t) => lower.includes(t)).length;
        return { s, overlap, score: overlap * 2 + (s.length > 60 ? 1 : 0) };
      })
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (!best || best.overlap === 0) continue;
    if (picked.some((p) => normaliseWhitespace(p.quote) === normaliseWhitespace(best.s))) continue;
    picked.push({
      page: chunk.page,
      heading: chunk.heading,
      quote: normaliseWhitespace(truncateWords(best.s, 42)),
      chunkId: chunk.id,
    });
    lines.push(best.s);
  }

  if (!picked.length) {
    return {
      answer:
        "This material does not contain a sentence that answers the question. The closest pages are listed on the right — check them, or ask a narrower question about this chapter.",
      sources: hits.slice(0, 2).map((h) => ({ page: h.chunk.page, heading: h.chunk.heading, quote: truncateWords(h.chunk.text, 30), chunkId: h.chunk.id })),
      confidence: "low",
      mode: "no-match",
    };
  }

  const answer =
    lines.length === 1
      ? normaliseWhitespace(lines[0])
      : `${normaliseWhitespace(lines[0])}\n\nAlso relevant:\n${lines.slice(1).map((l) => `• ${normaliseWhitespace(l)}`).join("\n")}`;

  return {
    answer,
    sources: picked.slice(0, 3),
    confidence: hits[0].score > 6 ? "high" : hits[0].score > 2.5 ? "medium" : "low",
    mode: "grounded",
  };
}

/* --------------------------- doubt solver --------------------------- */

type FormulaHint = { match: RegExp; topic: string; formula: string; note: string };

const FORMULAS: FormulaHint[] = [
  { match: /percent|%|percentage/i, topic: "Percentages", formula: "Part = (Percentage ÷ 100) × Whole; Percentage change = (Change ÷ Original) × 100", note: "Keep the base clear: 'increase by 20%' multiplies by 1.2." },
  { match: /profit|loss|cost price|selling price|\bcp\b|\bsp\b/i, topic: "Profit & Loss", formula: "Profit% = (SP − CP) ÷ CP × 100; SP = CP × (100 + Profit%) ÷ 100", note: "Discount is always on the marked price, profit always on cost price." },
  { match: /speed|distance|train|km\/?h|m\/s/i, topic: "Time, Speed & Distance", formula: "Speed = Distance ÷ Time; 1 km/h = 5/18 m/s", note: "For a train crossing a platform, distance = train length + platform length." },
  { match: /work|pipe|cistern|days to finish/i, topic: "Time & Work", formula: "Work rate = 1 ÷ days; combined rate = 1/a + 1/b → time = ab ÷ (a + b)", note: "Convert every person/pipe into a per-day rate before adding." },
  { match: /interest|compound|simple interest|\bsi\b|\bci\b/i, topic: "Interest", formula: "SI = P × R × T ÷ 100; CI = P(1 + R/100)^T − P", note: "For CI, the rate compounds every period — halve the rate for half-yearly." },
  { match: /average|mean/i, topic: "Averages", formula: "Average = Sum ÷ Count; new average = old average + (new value − old average) ÷ (n + 1)", note: "In weighted averages, weight by the number of items, not by the groups." },
  { match: /ratio|proportion/i, topic: "Ratio & Proportion", formula: "a : b = c : d ⇒ ad = bc; divide a total T in ratio a:b as T × a/(a+b)", note: "Convert ratios to fractions of the total before adding parts." },
  { match: /area|perimeter|volume|mensuration|circle|triangle|sphere|cylinder/i, topic: "Mensuration", formula: "Circle area = πr²; triangle = ½ × base × height; cylinder volume = πr²h", note: "Check whether the question asks for a curved surface or the total surface." },
  { match: /sin|cos|tan|height|angle of elevation/i, topic: "Trigonometry", formula: "tan θ = opposite ÷ adjacent; sin θ = opposite ÷ hypotenuse; cos θ = adjacent ÷ hypotenuse", note: "Draw the right triangle and mark the given angle before choosing the ratio." },
  { match: /probability|chance/i, topic: "Probability", formula: "P(E) = favourable outcomes ÷ total outcomes", note: "For 'at least one', use 1 − P(none)." },
  { match: /article|constitution|fundamental right|parliament|president/i, topic: "Polity", formula: "Anchor each right/article to its Part of the Constitution and to a landmark case.", note: "Assertion–reason needs you to test each statement separately first." },
  { match: /scheme|yojana|mission|subsidy/i, topic: "Government Schemes", formula: "For each scheme, recall ministry, launch year, beneficiary and one key number.", note: "In Prelims, ministries and launch years are the usual differentiators." },
];

export type DoubtStep = { label: string; body: string };

export function solveDoubt(question: string, chunks: IndexedChunk[] = []): {
  steps: DoubtStep[];
  sources: Source[];
  topic: string;
  mode: "grounded" | "method" | "no-match";
  disclaimer: string;
} {
  const hits = chunks.length ? bm25(question, chunks, 2) : [];
  const grounded = hits.length && hits[0].score > 1.6 ? answerFromMaterial(question, chunks) : null;
  const hint = FORMULAS.find((f) => f.match.test(question));
  const numbers = (question.match(/-?\d+(\.\d+)?/g) ?? []).slice(0, 6);

  const steps: DoubtStep[] = [
    { label: "1. Read what is asked", body: `The question asks: “${normaliseWhitespace(truncateWords(question, 40))}”. Underline the quantity you must find and the unit it must be in.` },
  ];

  if (hint) {
    steps.push({ label: "2. Pick the concept", body: `${hint.topic}. ${hint.formula}.` });
    if (numbers.length) steps.push({ label: "3. Substitute", body: `Write the given values (${numbers.join(", ")}) beside the matching symbols in the formula, keep units consistent, then simplify one step at a time.` });
    steps.push({ label: "4. Sanity check", body: hint.note });
  } else if (grounded) {
    steps.push({ label: "2. What your material says", body: grounded.answer.split("\n")[0] });
    steps.push({ label: "3. Link it to the question", body: "Read the quoted line with the question in mind: which words in the question does it answer? Write that link in one sentence — that sentence is your answer." });
  } else {
    steps.push({ label: "2. Break it down", body: "Identify the subject, the chapter it belongs to, and one definition you can state exactly. If you cannot, that chapter is the real gap — open the material and revise the definition first." });
    steps.push({ label: "3. Attempt, then check", body: "Write your answer in two lines, then compare with the source page. Note the exact word you got wrong — that is the revision target." });
  }

  const expr = extractExpression(question);
  if (expr) {
    const value = safeEval(expr);
    if (value !== null) steps.push({ label: "Computed", body: `${expr} = ${value}. Show this line in your rough work; it is the arithmetic only, so still write the reasoning step above it.` });
  }

  return {
    steps,
    sources: grounded?.sources ?? [],
    topic: hint?.topic ?? grounded?.sources[0]?.heading ?? "General",
    mode: grounded ? "grounded" : hint ? "method" : "no-match",
    disclaimer:
      "AI-assisted working. It shows method and source lines, not an official answer key. Check the final step against your textbook or the official paper.",
  };
}

/** Only accept a clean arithmetic expression — never arbitrary code. */
export function extractExpression(text: string): string | null {
  const cleaned = text.replace(/[×x]/gi, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s+/g, "");
  const m = cleaned.match(/(\d+(\.\d+)?[+\-*/^%()]*)+/);
  if (!m) return null;
  const expr = m[0];
  if (!/[+\-*/^%]/.test(expr) || expr.length < 3 || expr.length > 40) return null;
  if (!/^[\d+\-*/^%().]+$/.test(expr)) return null;
  if (/[+*/^]$/.test(expr)) return null;
  return expr;
}

export function safeEval(expr: string): number | null {
  // Shunting-yard: no eval, no Function constructor.
  const tokens = expr.match(/\d+(\.\d+)?|[+\-*/^%()]/g);
  if (!tokens) return null;
  const prec: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 };
  const out: string[] = [];
  const ops: string[] = [];
  let prev: string | null = null;
  for (const t of tokens) {
    if (/^\d/.test(t)) out.push(t);
    else if (t === "(") ops.push(t);
    else if (t === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") out.push(ops.pop()!);
      if (ops.pop() !== "(") return null;
    } else if (t === "-" && (prev === null || prev === "(" || prec[prev])) {
      out.push("0"); // unary minus
      ops.push("-");
    } else {
      while (ops.length && ops[ops.length - 1] !== "(" && prec[ops[ops.length - 1]] >= prec[t]) out.push(ops.pop()!);
      ops.push(t);
    }
    prev = t;
  }
  while (ops.length) {
    const op = ops.pop()!;
    if (op === "(") return null;
    out.push(op);
  }
  const stack: number[] = [];
  for (const t of out) {
    if (/^\d/.test(t)) stack.push(Number(t));
    else {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) return null;
      const v = t === "+" ? a + b : t === "-" ? a - b : t === "*" ? a * b : t === "/" ? (b === 0 ? NaN : a / b) : t === "%" ? a % b : Math.pow(a, b);
      if (!Number.isFinite(v)) return null;
      stack.push(v);
    }
  }
  if (stack.length !== 1 || !Number.isFinite(stack[0])) return null;
  return Math.round(stack[0] * 10000) / 10000;
}
