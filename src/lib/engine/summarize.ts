/**
 * Summary + notes generation.
 * Four summary lengths, exam-style revision notes, glossary, mind map,
 * mnemonics, formula sheet and a last-week one-pager.
 * Every line is extractive, so a student can always check it against the source.
 */
import {
  contentWords, detectChapters, extractSummary, keyPhrases, normaliseWhitespace,
  rankSentences, splitSentences, truncateWords, wordCount,
} from "./text";

export type SummaryBundle = {
  oneLine: string;
  fiveBullets: string[];
  onePage: string[];
  detailed: string[];
  readingMinutes: number;
  keywords: { phrase: string; count: number }[];
};

export function buildSummary(title: string, text: string): SummaryBundle {
  const sentences = splitSentences(text);
  const ranked = rankSentences(text).sort((a, b) => b.score - a.score);

  const oneLineSource =
    ranked.find((s) => s.text.split(/\s+/).length <= 34 && s.text.length > 45)?.text ??
    ranked[0]?.text ??
    title;
  const oneLine = normaliseWhitespace(truncateWords(oneLineSource, 30));

  const bullets = ranked
    .filter((s) => s.text.split(/\s+/).length >= 6)
    .slice(0, 5)
    .map((s) => normaliseWhitespace(truncateWords(s.text, 32)));

  const onePage = extractSummary(text, Math.min(0.34, 26 / Math.max(sentences.length, 1)));
  const detailed = extractSummary(text, Math.min(0.62, 60 / Math.max(sentences.length, 1)));

  return {
    oneLine,
    fiveBullets: bullets.length ? bullets : [normaliseWhitespace(truncateWords(text, 40))],
    onePage,
    detailed,
    readingMinutes: Math.max(1, Math.round(wordCount(text) / 190)),
    keywords: keyPhrases(text, 10),
  };
}

export type RevisionNote = {
  sections: { title: string; bullets: string[] }[];
  examPointers: string[];
  traps: string[];
};

export function buildRevisionNotes(text: string): RevisionNote {
  const chapters = detectChapters(text).slice(0, 8);
  const sections = chapters.map((chapter) => {
    const scored = rankSentences(chapter.text).sort((a, b) => b.score - a.score);
    const bullets = scored
      .filter((s) => s.text.split(/\s+/).length >= 5)
      .slice(0, 5)
      .map((s) => normaliseWhitespace(truncateWords(s.text, 36)));
    return { title: chapter.title, bullets };
  });

  const all = rankSentences(text);
  const examPointers = all
    .filter((s) => /\b\d{3,4}\b|\b(19|20)\d{2}\b|Article\s+\d+|Section\s+\d+|per ?cent|%|first|largest|highest|only/.test(s.text))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((s) => normaliseWhitespace(truncateWords(s.text, 30)));

  const traps = all
    .filter((s) => /\bnot\b|\bexcept\b|\bunlike\b|\bhowever\b|\bbut\b|\bwhereas\b/.test(s.text))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => normaliseWhitespace(truncateWords(s.text, 28)));

  return { sections, examPointers, traps };
}

export type GlossaryTerm = { term: string; definition: string; page: number };

const DEF_RE = /^([A-Z][A-Za-z0-9'’\- ]{2,48}?)\s+(?:is|are|means|refers to|denotes|can be defined as)\s+(.{20,220})$/;

export function buildGlossary(text: string): GlossaryTerm[] {
  const out: GlossaryTerm[] = [];
  const seen = new Set<string>();
  const lines = text.replace(/\r/g, "").split("\n");
  for (const line of lines) {
    const m = line.trim().match(/^([A-Z][A-Za-z0-9'’\- ]{2,44}?)\s*[:\u2013-]\s*(.{20,240})$/);
    if (m) {
      const term = m[1].trim();
      if (!seen.has(term.toLowerCase())) {
        seen.add(term.toLowerCase());
        out.push({ term, definition: normaliseWhitespace(m[2]), page: 1 });
      }
    }
  }
  for (const s of splitSentences(text)) {
    const m = s.match(DEF_RE);
    if (!m) continue;
    const term = m[1].trim();
    if (term.split(/\s+/).length > 5 || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    out.push({ term, definition: normaliseWhitespace(truncateWords(m[2], 32)), page: 1 });
  }
  if (out.length < 4) {
    for (const k of keyPhrases(text, 14)) {
      if (out.length >= 10) break;
      if (seen.has(k.phrase.toLowerCase())) continue;
      const sentence = splitSentences(text).find((s) => s.toLowerCase().includes(k.phrase.toLowerCase())) ?? "";
      if (!sentence) continue;
      seen.add(k.phrase.toLowerCase());
      out.push({ term: k.phrase, definition: normaliseWhitespace(truncateWords(sentence, 30)), page: 1 });
    }
  }
  return out.slice(0, 14);
}

export type MindMap = { root: string; branches: { title: string; leaves: string[] }[] };

export function buildMindMap(title: string, text: string): MindMap {
  const chapters = detectChapters(text).slice(0, 6);
  const branches = chapters.map((c) => ({
    title: truncateWords(c.title, 7),
    leaves: keyPhrases(c.text, 4).map((k) => truncateWords(k.phrase, 5)),
  }));
  if (!branches.length) {
    branches.push({ title: "Core ideas", leaves: keyPhrases(text, 6).map((k) => k.phrase) });
  }
  return { root: truncateWords(title, 6), branches };
}

/** A memory hook, not magic: acronym from the first letters of the key terms. */
export function buildMnemonic(text: string): { phrase: string; hook: string; terms: string[] } {
  const terms = keyPhrases(text, 6).map((k) => k.phrase.split(/\s+/).slice(0, 2).join(" "));
  const letters = terms.map((t) => t[0]?.toUpperCase() ?? "").join("");
  const hooks = [
    "Picture each letter as a room; walk through them in order.",
    "Say the letters out loud twice, then recall the list without looking.",
    "Chain the terms into one short story set in your own city.",
  ];
  const hook = hooks[letters.length % hooks.length];
  return { phrase: letters || "STUDY", hook, terms };
}

const FORMULA_RE =
  /[A-Za-z0-9)\]]\s*=\s*[^=\n]{2,60}|[^\n]{0,30}(?:√|π|%|×|\/)\s*[^\n]{2,40}|\b(?:sin|cos|tan|log)\s*[θA-Za-z0-9^]+\s*=/;

export function buildFormulaSheet(text: string): string[] {
  const found = text
    .split(/[\n.;]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3 && s.length < 110 && FORMULA_RE.test(s));
  return [...new Set(found)].slice(0, 18);
}

export function buildOnePager(title: string, text: string) {
  const summary = buildSummary(title, text);
  const notes = buildRevisionNotes(text);
  const glossary = buildGlossary(text).slice(0, 8);
  const pointers = notes.examPointers.slice(0, 5);
  return { title, summary, glossary, pointers };
}

export function subjectGuess(text: string): { subject: string; topic: string; confidence: number } {
  const cues: Record<string, string[]> = {
    "Polity & Governance": ["constitution", "article", "parliament", "judiciary", "federal", "amendment", "president", "governor", "panchayat", "fundamental rights"],
    History: ["dynasty", "mughal", "british", "freedom", "movement", "ancient", "medieval", "empire", "revolt", "congress"],
    Geography: ["monsoon", "river", "climate", "latitude", "soil", "rainfall", "plateau", "coast", "himalaya", "ocean"],
    Economy: ["inflation", "gdp", "rbi", "budget", "fiscal", "tax", "bank", "trade", "subsidy", "investment"],
    "Environment & Ecology": ["ecosystem", "biodiversity", "climate change", "pollution", "species", "forest", "wetland", "carbon"],
    "Science & Technology": ["physics", "chemistry", "biology", "space", "satellite", "dna", "atom", "energy", "technology"],
    "Quantitative Aptitude": ["percentage", "ratio", "profit", "train", "pipe", "average", "interest", "triangle", "area"],
    English: ["synonym", "antonym", "idiom", "grammar", "passage", "sentence", "vocabulary"],
    Reasoning: ["series", "analogy", "coding", "syllogism", "blood relation", "direction", "puzzle"],
    "Current Affairs": ["scheme", "summit", "index", "award", "appointed", "launched", "2024", "2025"],
  };
  const words = contentWords(text);
  const lower = text.toLowerCase();
  let best = { subject: "General Studies", topic: "Core concepts", confidence: 0.35 };
  for (const [subject, terms] of Object.entries(cues)) {
    const hits = terms.reduce((n, t) => n + (lower.includes(t) ? 1 : 0), 0);
    const conf = Math.min(0.95, 0.3 + hits / (terms.length * 0.7));
    if (conf > best.confidence) {
      const topics = keyPhrases(text, 3).map((k) => k.phrase);
      best = { subject, topic: topics[0] ?? "Core concepts", confidence: Number(conf.toFixed(2)) };
    }
  }
  if (!words.length) best.confidence = 0.1;
  return best;
}
