/** Flashcard generation: definition, cloze and fact cards with source refs. */
import { contentWords, keyPhrases, normaliseWhitespace, rankSentences, seededRandom, shuffle, splitSentences, truncateWords } from "./text";

export type GeneratedCard = {
  front: string;
  back: string;
  type: "basic" | "cloze";
  tags: string[];
  sourceRef: string;
};

const DEF_RE = /^([A-Z][A-Za-z0-9'’\- ]{2,46}?)\s+(?:is|are|means|refers to|denotes)\s+(.{18,240})$/;

export function generateCards(text: string, title: string, limit = 24, seed = "cards"): GeneratedCard[] {
  const rnd = seededRandom(seed + title);
  const sentences = rankSentences(text).sort((a, b) => b.score - a.score);
  const glossary = keyPhrases(text, 18).map((k) => k.phrase);
  const out: GeneratedCard[] = [];
  const seen = new Set<string>();

  const add = (card: GeneratedCard) => {
    const key = normaliseWhitespace(card.front).toLowerCase();
    if (seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push(card);
  };

  // 1. Definition cards — the highest-value recall unit.
  for (const s of sentences) {
    const m = s.text.match(DEF_RE);
    if (!m) continue;
    const term = m[1].trim();
    add({
      front: `What is ${term}?`,
      back: normaliseWhitespace(truncateWords(s.text, 40)),
      type: "basic",
      tags: [title],
      sourceRef: `p.${s.page} · ${truncateWords(title, 5)}`,
    });
  }

  // 2. Cloze cards — delete the key term from a fact-bearing sentence.
  const lower = text.toLowerCase();
  for (const s of sentences) {
    if (s.text.split(/\s+/).length < 7) continue;
    const candidates = contentWords(s.text).filter((w) => w.length > 4 && lower.split(w).length > 2);
    if (!candidates.length) continue;
    const term = shuffle(candidates, rnd).sort((a, b) => b.length - a.length)[0];
    const original = s.text.match(new RegExp(`\\b${escapeRe(term)}\\b`, "i"))?.[0];
    if (!original) continue;
    add({
      front: normaliseWhitespace(s.text.replace(new RegExp(`\\b${escapeRe(original)}\\b`, "i"), "______")),
      back: original,
      type: "cloze",
      tags: [title],
      sourceRef: `p.${s.page} · ${truncateWords(title, 5)}`,
    });
    if (out.length > limit * 1.6) break;
  }

  // 3. Concept cards from glossary terms — answered by the best source sentence.
  for (const phrase of glossary) {
    if (out.length >= limit) break;
    const sentence = sentences.find((s) => s.text.toLowerCase().includes(phrase.toLowerCase()));
    if (!sentence) continue;
    add({
      front: `Explain: ${phrase}`,
      back: normaliseWhitespace(truncateWords(sentence.text, 34)),
      type: "basic",
      tags: [title],
      sourceRef: `p.${sentence.page} · ${truncateWords(title, 5)}`,
    });
  }

  // 4. Fill the deck with Q→A recall from strong sentences if still short.
  for (const s of sentences) {
    if (out.length >= limit) break;
    const words = s.text.split(/\s+/);
    if (words.length < 9) continue;
    add({
      front: `Recall the key point: ${truncateWords(s.text.split(/[,;]/)[0], 9)}…?`,
      back: normaliseWhitespace(s.text),
      type: "basic",
      tags: [title],
      sourceRef: `p.${s.page} · ${truncateWords(title, 5)}`,
    });
  }

  return out.slice(0, limit);
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Build one card from a question the student got wrong. */
export function cardFromQuestion(stem: string, correctAnswer: string, explanation: string, ref: string): GeneratedCard {
  return {
    front: normaliseWhitespace(stem),
    back: `${correctAnswer}${explanation ? `\n\n${normaliseWhitespace(explanation)}` : ""}`,
    type: "basic",
    tags: ["mistake", "auto-generated"],
    sourceRef: ref,
  };
}

export const cardTextFromMaterial = (text: string) => splitSentences(text).slice(0, 3).join(" ");
