/**
 * Text engine: sentence splitting, tokenising, TF-IDF scoring, keyword and
 * chapter detection, chunking and BM25 retrieval.
 *
 * This is deliberately dependency-free and deterministic. It powers summaries,
 * flashcards, quiz generation and "ask the document" when no hosted LLM key is
 * configured, so the product is fully usable offline / on a slow connection.
 */

const STOP = new Set(
  `a an and are as at be been being but by can could did do does for from had has have he her him his how i if in into is it its itself just may might more most must my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your also between during above below both each few many any all because before after again further here about upon within without across among per via etc eg ie`
    .split(/\s+/)
    .filter(Boolean),
);

export const tokenize = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9][a-z0-9'’-]*/g) ?? []).map((t) => t.replace(/[’']s$/, ""));

export const stem = (w: string): string => {
  if (w.length <= 4) return w;
  return w
    .replace(/(izations|isation|ization|ations|ation|ments|ment|ingly|edly|ness|ities|ity|ies|ied)$/, "")
    .replace(/(ing|ers|er|ed|es|s|ly)$/, "");
};

export const contentWords = (text: string): string[] => tokenize(text).filter((t) => !STOP.has(t) && t.length > 2);

const ABBREV = /(mr|mrs|ms|dr|prof|sr|jr|vs|etc|e\.g|i\.e|fig|no|art|sec|st|inc|ltd|govt|approx)$/i;

export function splitSentences(text: string): string[] {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const raw = clean.split(/(?<=[.!?])\s+(?=[A-Z"'(₹0-9])/);
  const out: string[] = [];
  for (const piece of raw) {
    const trimmed = piece.trim();
    if (!trimmed) continue;
    const lastWord = trimmed.split(/\s+/).slice(-1)[0].replace(/[.!?]+$/, "");
    if (out.length && ABBREV.test(lastWord)) {
      out[out.length - 1] += " " + trimmed; // glue abbreviation fragments back
    } else {
      out.push(trimmed);
    }
  }
  return out.filter((s) => s.split(/\s+/).length > 2 || /[?]$/.test(s));
}

export function paragraphs(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter((p) => p.length > 0);
}

export type SentenceScore = { text: string; index: number; score: number; page: number };

export function rankSentences(text: string, pageWords = 420): SentenceScore[] {
  const sents = splitSentences(text);
  if (!sents.length) return [];
  const docs = sents.map((s) => contentWords(s).map(stem));
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;

  let charCount = 0;
  const result: SentenceScore[] = sents.map((text, index) => {
    const page = Math.max(1, Math.ceil((charCount + text.length / 2) / (pageWords * 6)));
    charCount += text.length;
    const tf = new Map<string, number>();
    for (const t of docs[index]) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const [t, f] of tf) {
      const idf = Math.log(1 + N / (1 + (df.get(t) ?? 1)));
      score += (f / Math.sqrt(docs[index].length || 1)) * idf;
    }
    // Lead bias: openings and headings carry the thesis.
    const lead = index < 2 ? 1.18 : index < 5 ? 1.06 : 1;
    // Facts with numbers, dates and proper nouns are exam-relevant.
    const factBonus = /\b\d{3,4}\b|\b(19|20)\d{2}\b|Article\s+\d+|Section\s+\d+/.test(text) ? 1.12 : 1;
    const longPenalty = text.split(/\s+/).length > 42 ? 0.94 : 1;
    return { text, index, page, score: score * lead * factBonus * longPenalty };
  });
  return result;
}

/** Extractive summary of roughly `ratio` of the document, in reading order. */
export function extractSummary(text: string, ratio: number): string[] {
  const ranked = rankSentences(text);
  const take = Math.max(1, Math.round(ranked.length * ratio));
  const chosen = [...ranked].sort((a, b) => b.score - a.score).slice(0, take);
  return chosen.sort((a, b) => a.index - b.index).map((s) => s.text);
}

export function keyPhrases(text: string, limit = 12): { phrase: string; count: number }[] {
  const tokens = contentWords(text);
  const unigram = new Map<string, number>();
  for (const t of tokens) unigram.set(t, (unigram.get(t) ?? 0) + 1);
  const bigram = new Map<string, number>();
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (STOP.has(a) || STOP.has(b)) continue;
    const key = `${a} ${b}`;
    bigram.set(key, (bigram.get(key) ?? 0) + 1);
  }
  const scored: { phrase: string; count: number; score: number }[] = [];
  for (const [phrase, count] of bigram) scored.push({ phrase, count, score: count * 2.2 });
  for (const [phrase, count] of unigram) {
    if (phrase.length < 4) continue;
    scored.push({ phrase, count, score: count + (phrase.length > 7 ? 0.6 : 0) });
  }
  // Prefer phrases that actually appear capitalised (proper nouns / terms).
  const lowerText = text.toLowerCase();
  const seen = new Set<string>();
  return scored
    .filter((s) => !seen.has(s.phrase) && (seen.add(s.phrase), true))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => ({
      phrase: titleCaseIfLower(s.phrase, lowerText),
      count: s.count,
    }));
}

function titleCaseIfLower(phrase: string, lowerText: string) {
  const idx = lowerText.indexOf(phrase);
  if (idx < 0) return phrase;
  const original = lowerText.slice(0, 0);
  void original;
  return phrase.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export type Chapter = { title: string; text: string; page: number };

const HEADING_RE =
  /^(chapter\s+\d+|unit\s+[ivx\d]+|part\s+[ivx\d]+|section\s+\d+|module\s+\d+|\d{1,2}[.)]\s+[A-Z])/i;

export function detectChapters(text: string): Chapter[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const chapters: Chapter[] = [];
  let current: Chapter = { title: "Overview", text: "", page: 1 };
  let charCount = 0;

  const flush = () => {
    if (current.text.trim().length > 80) chapters.push({ ...current, text: current.text.trim() });
    current = { title: "", text: "", page: 1 };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      current.text += "\n";
      continue;
    }
    const words = line.split(/\s+/);
    const looksHeading =
      words.length <= 10 &&
      line.length <= 82 &&
      !/[.;:,]$/.test(line) &&
      (HEADING_RE.test(line) || (/^[A-Z0-9\s&–—:-]+$/.test(line) && line.length > 4) || /^[A-Z][A-Za-z\s&,'-]+$/.test(line) && words.length <= 7);

    if (looksHeading && current.text.trim().length > 60) {
      flush();
      current.title = line.replace(/\s+/g, " ").replace(/^\d+[.)]\s*/, "");
      current.page = Math.max(1, Math.ceil(charCount / 2500));
      charCount += line.length;
      continue;
    }
    if (!current.title && looksHeading) {
      current.title = line.replace(/\s+/g, " ");
      current.page = Math.max(1, Math.ceil(charCount / 2500));
      charCount += line.length;
      continue;
    }
    current.text += line + "\n";
    charCount += line.length + 1;
  }
  if (current.text.trim().length > 80) chapters.push({ ...current, text: current.text.trim() });
  if (!chapters.length) chapters.push({ title: "Overview", text: text.trim(), page: 1 });
  return chapters.map((c, i) => ({ ...c, title: c.title || `Section ${i + 1}` }));
}

export type TextChunk = { idx: number; heading: string; page: number; text: string };

export function chunkText(text: string, targetWords = 170, overlap = 30): TextChunk[] {
  const chapters = detectChapters(text);
  const chunks: TextChunk[] = [];
  let idx = 0;
  for (const chapter of chapters) {
    const sents = splitSentences(chapter.text);
    let buffer: string[] = [];
    let words = 0;
    const push = () => {
      if (!buffer.length) return;
      chunks.push({ idx: idx++, heading: chapter.title, page: chapter.page, text: buffer.join(" ") });
      buffer = buffer.slice(-overlap);
      words = buffer.join(" ").split(/\s+/).length;
    };
    for (const s of sents) {
      const w = s.split(/\s+/).length;
      if (words + w > targetWords && buffer.length) push();
      buffer.push(s);
      words += w;
    }
    if (buffer.length) {
      chunks.push({ idx: idx++, heading: chapter.title, page: chapter.page, text: buffer.join(" ") });
    }
  }
  return chunks.length ? chunks : [{ idx: 0, heading: "Overview", page: 1, text }];
}

/* ------------------------------- BM25 -------------------------------- */

export type IndexedChunk = { id: string; idx: number; heading: string; page: number; text: string };

export function bm25(query: string, chunks: IndexedChunk[], k = 4): { chunk: IndexedChunk; score: number }[] {
  const qTerms = [...new Set(contentWords(query).map(stem))];
  if (!qTerms.length) return [];
  const docs = chunks.map((c) => contentWords(c.text).map(stem));
  const N = docs.length || 1;
  const avg = docs.reduce((a, d) => a + d.length, 0) / N || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);

  const k1 = 1.5;
  const b = 0.75;
  return chunks
    .map((chunk, i) => {
      const d = docs[i];
      const tf = new Map<string, number>();
      for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
      let score = 0;
      for (const q of qTerms) {
        const f = tf.get(q) ?? 0;
        if (!f) continue;
        const idf = Math.log(1 + (N - (df.get(q) ?? 0) + 0.5) / ((df.get(q) ?? 0) + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg)));
      }
      // Exact phrase / proper-noun bonus.
      if (query.length > 3 && chunk.text.toLowerCase().includes(query.toLowerCase())) score *= 1.35;
      return { chunk, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
export const readingMinutes = (text: string) => Math.max(1, Math.round(wordCount(text) / 190));

export function normaliseWhitespace(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

export function truncateWords(s: string, n: number) {
  const w = s.split(/\s+/);
  return w.length <= n ? s : w.slice(0, n).join(" ") + "…";
}

/** Deterministic pseudo-random (so generated content is stable between runs). */
export function seededRandom(seedStr: string) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  let state = h >>> 0;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
