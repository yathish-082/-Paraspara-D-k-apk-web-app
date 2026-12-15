/**
 * Answer-writing evaluation (UPSC Mains / Group 1 Mains).
 * Heuristic rubric: structure, content coverage, directive, length and clarity.
 * Clearly labelled as AI-assisted — a mentor remains the final judge.
 */

export type WritingFeedback = {
  overall: number;
  max: number;
  wordCount: number;
  criteria: { key: string; label: string; score: number; max: number; note: string }[];
  strengths: string[];
  fixes: string[];
  missingKeywords: string[];
};

const DIRECTIVES = /\b(discuss|examine|analyse|analyze|critically|comment|evaluate|assess|elaborate|explain|justify|substantiate)\b/i;

const CONNECTORS = ["however", "therefore", "consequently", "moreover", "on the other hand", "whereas", "thus", "hence", "in contrast", "as a result"];
const STRUCTURE_MARKERS = ["introduction", "conclusion", "way forward", "suggest", "recommend", "measures", "challenges", "significance", "background", "evidence"];

export function evaluateAnswer(
  text: string,
  opts: { limitWords?: number; directive?: string; expectedKeywords?: string[] } = {},
): WritingFeedback {
  const limit = opts.limitWords ?? 150;
  const clean = text.trim();
  const words = clean ? clean.split(/\s+/).length : 0;
  const paras = clean.split(/\n\s*\n/).filter((p) => p.trim().length > 10);
  const lower = clean.toLowerCase();
  const sentences = clean.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const avgSentence = sentences.length ? words / sentences.length : 0;
  const bullets = (clean.match(/^\s*[-•*]\s+/gm) ?? []).length;

  const criteria: WritingFeedback["criteria"] = [];
  const strengths: string[] = [];
  const fixes: string[] = [];

  // Length: the exam pen is unforgiving.
  const lengthRatio = limit ? words / limit : 1;
  let lengthScore = 5;
  if (lengthRatio >= 0.9 && lengthRatio <= 1.1) lengthScore = 10;
  else if (lengthRatio >= 0.75 && lengthRatio <= 1.25) lengthScore = 7;
  else if (lengthRatio < 0.5 || lengthRatio > 1.6) lengthScore = 3;
  criteria.push({
    key: "length",
    label: `Length (${words}/${limit} words)`,
    score: lengthScore,
    max: 10,
    note:
      lengthRatio > 1.1
        ? "Over the limit. Cut adjectives and merge repetitive examples."
        : lengthRatio < 0.9
          ? "Under the limit. Add one example and one data point."
          : "Within the word limit.",
  });
  if (lengthScore >= 7) strengths.push("Length is close to the asked limit.");
  else fixes.push(lengthRatio < 0.9 ? `Add about ${Math.max(10, limit - words)} words of substance (example + data).` : `Trim about ${words - limit} words.`);

  // Structure: intro–body–conclusion, paragraphs, connectors.
  const hasIntro = paras.length >= 1 && clean.split(/\n\s*\n/)[0].split(/\s+/).length >= 12;
  const hasConclusion = /\b(conclusion|thus|therefore|way forward|in conclusion|to conclude)\b/i.test(clean.slice(-Math.max(220, clean.length * 0.25)));
  const connectorCount = CONNECTORS.filter((c) => lower.includes(c)).length;
  const structureScore = Math.min(10, (hasIntro ? 3 : 1) + (paras.length >= 3 ? 3 : paras.length) + (hasConclusion ? 2 : 0) + Math.min(2, connectorCount / 2));
  criteria.push({
    key: "structure",
    label: "Structure",
    score: Math.round(structureScore),
    max: 10,
    note: `${paras.length} paragraph${paras.length === 1 ? "" : "s"}${hasConclusion ? ", closing lines present" : ", no clear conclusion"}. ${connectorCount} linking phrase${connectorCount === 1 ? "" : "s"}.`,
  });
  if (structureScore >= 7) strengths.push("Clear paragraph structure with a closing synthesis.");
  else fixes.push("Write in 3 blocks: opening definition, body with 2 examples, closing way-forward.");

  // Directive: did the answer actually do what was asked?
  const directive = opts.directive ?? (clean.match(DIRECTIVES)?.[0] ?? "discuss");
  const directiveDepth: Record<string, string[]> = {
    critically: ["however", "although", "limitation", "on the other hand", "counter"],
    examine: ["cause", "reason", "factor", "because", "consequence"],
    analyse: ["factor", "pattern", "trend", "because", "therefore"],
    evaluate: ["merit", "demerit", "success", "limitation", "outcome"],
    discuss: ["both", "on the one hand", "example", "case", "however"],
    justify: ["because", "evidence", "example", "data", "therefore"],
    comment: ["view", "argument", "evidence", "balance", "however"],
  };
  const keys = directiveDepth[directive.toLowerCase()] ?? directiveDepth.discuss;
  const depthHits = keys.filter((k) => lower.includes(k)).length;
  const directiveScore = Math.min(10, 4 + depthHits * 1.5 + (/\b(for example|e\.g\.|such as|case of)\b/i.test(lower) ? 2 : 0));
  criteria.push({
    key: "directive",
    label: `Directive — “${directive}”`,
    score: Math.round(directiveScore),
    max: 10,
    note: depthHits >= 2 ? "Balanced treatment of the directive." : `Use the language of “${directive}”: ${keys.slice(0, 3).join(", ")}.`,
  });
  if (directiveScore >= 7) strengths.push(`The answer addresses the directive (“${directive}”).`);
  else fixes.push(`The directive “${directive}” needs explicit treatment — add ${keys.slice(0, 2).join(" and ")}.`);

  // Content coverage.
  const expected = (opts.expectedKeywords ?? []).filter(Boolean);
  const missing = expected.filter((k) => !lower.includes(k.toLowerCase()));
  const coverage = expected.length ? (expected.length - missing.length) / expected.length : structureScore >= 6 ? 0.6 : 0.4;
  const contentScore = Math.min(10, Math.round(coverage * 10 + (STRUCTURE_MARKERS.filter((m) => lower.includes(m)).length >= 3 ? 1 : 0)));
  criteria.push({
    key: "content",
    label: "Content coverage",
    score: contentScore,
    max: 10,
    note: expected.length
      ? `${expected.length - missing.length}/${expected.length} expected keywords used.`
      : "No syllabus keywords supplied — generic coverage used.",
  });
  if (missing.length) fixes.push(`Bring in: ${missing.slice(0, 5).join(", ")}.`);

  // Clarity.
  let clarity = 9;
  if (avgSentence > 30) clarity -= 3;
  if (avgSentence < 8) clarity -= 2;
  if (/\b(very|really|actually|basically)\b/i.test(lower)) clarity -= 1;
  if (bullets === 0 && words > 120) clarity -= 1;
  criteria.push({
    key: "clarity",
    label: "Clarity",
    score: Math.max(3, clarity),
    max: 10,
    note: `Average sentence length ${avgSentence.toFixed(0)} words. ${bullets ? `${bullets} bullet points.` : "No bullets — a short list of measures helps."}`,
  });
  if (clarity >= 7) strengths.push("Sentences are readable and direct.");
  else fixes.push("Split long sentences; aim for 15–20 words each.");

  const total = criteria.reduce((s, c) => s + c.score, 0);
  const overall = Math.round((total / (criteria.length * 10)) * 100) / 10;

  return {
    overall,
    max: 10,
    wordCount: words,
    criteria,
    strengths: strengths.length ? strengths.slice(0, 3) : ["You started — the first draft is the hardest part."],
    fixes: fixes.slice(0, 4),
    missingKeywords: missing.slice(0, 8),
  };
}
