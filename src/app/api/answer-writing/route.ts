/**
 * Answer writing (UPSC Mains / Group 1 style).
 * Authored practice prompts — explicitly NOT previous-year questions.
 * Evaluation is a transparent rubric, not an official examiner's mark.
 */
import { api, badRequest, withUser } from "@/lib/api";
import { all, now, run, toJson, uid } from "@/lib/db";
import { evaluateAnswer } from "@/lib/engine/writing";
import { touchStreak } from "@/lib/auth";

export const dynamic = "force-dynamic";

const PROMPTS = [
  {
    id: "aw-1",
    subject: "Polity & Governance",
    topic: "Fundamental Rights",
    directive: "critically examine",
    limitWords: 150,
    marks: 10,
    prompt:
      "Article 32 has been called the heart and soul of the Constitution. Critically examine its role in making fundamental rights effective.",
    keywords: ["article 32", "writ", "supreme court", "habeas corpus", "mandamus", "ambedkar", "article 226", "public interest litigation"],
  },
  {
    id: "aw-2",
    subject: "Economy",
    topic: "Inflation, monetary policy & RBI",
    directive: "discuss",
    limitWords: 150,
    marks: 10,
    prompt:
      "Discuss how India's flexible inflation targeting framework has changed the conduct of monetary policy since 2016.",
    keywords: ["repo rate", "monetary policy committee", "consumer price index", "4 per cent", "tolerance band", "transmission", "rbi"],
  },
  {
    id: "aw-3",
    subject: "Environment & Ecology",
    topic: "Climate change & conventions",
    directive: "evaluate",
    limitWords: 250,
    marks: 15,
    prompt:
      "Evaluate India's progress on its climate commitments. Where does the gap between pledges and implementation lie?",
    keywords: ["nationally determined contributions", "net zero", "renewable energy", "solar", "cop", "adaptation", "finance"],
  },
  {
    id: "aw-4",
    subject: "Geography",
    topic: "Climatology & Indian monsoon",
    directive: "discuss",
    limitWords: 150,
    marks: 10,
    prompt:
      "Discuss the causes of monsoon variability in India and its consequences for agriculture and inflation.",
    keywords: ["el nino", "la nina", "indian ocean dipole", "monsoon trough", "kharif", "food inflation", "rainfall"],
  },
  {
    id: "aw-5",
    subject: "History",
    topic: "Freedom struggle 1857–1947",
    directive: "examine",
    limitWords: 150,
    marks: 10,
    prompt:
      "Examine how the Swadeshi movement of 1905 changed the character of the Indian national movement.",
    keywords: ["partition of bengal", "boycott", "swaraj", "tilak", "extremists", "surat split", "indigenous industry"],
  },
  {
    id: "aw-6",
    subject: "Polity & Governance",
    topic: "Federalism & Centre–State relations",
    directive: "analyse",
    limitWords: 250,
    marks: 15,
    prompt:
      "Analyse the tensions in Indian federalism and suggest institutional measures to strengthen cooperative federalism.",
    keywords: ["gst council", "finance commission", "governor", "inter-state council", "niti aayog", "fiscal federalism", "cooperative federalism"],
  },
];

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const history = await all<any>(
        "SELECT id, prompt, directive, limit_words, word_count, overall, created_at FROM writing_submissions WHERE user_id=? ORDER BY created_at DESC LIMIT 20",
        user.id,
      );
      const avg = history.length ? Math.round((history.reduce((s, h) => s + Number(h.overall), 0) / history.length) * 10) / 10 : null;
      return {
        prompts: PROMPTS,
        history: history.map((h) => ({ ...h, feedback: undefined })),
        averageScore: avg,
        note: "Practice prompts are authored by Paraspara Dīkṣā to mirror the real directive words. They are not previous-year questions.",
        rubric: ["Length", "Structure", "Directive", "Content coverage", "Clarity"],
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const text = String(body.text ?? "").trim();
      if (text.split(/\s+/).filter(Boolean).length < 25) {
        throw badRequest("Write at least 25 words — a two-line answer cannot be assessed properly.");
      }
      const promptId = String(body.promptId ?? "");
      const prompt = PROMPTS.find((p) => p.id === promptId) ?? {
        id: "aw-custom",
        subject: String(body.subject ?? "General Studies"),
        topic: String(body.topic ?? "Custom prompt"),
        directive: String(body.directive ?? "discuss"),
        limitWords: Number(body.limitWords ?? 150),
        marks: Number(body.marks ?? 10),
        prompt: String(body.prompt ?? "Custom answer"),
        keywords: Array.isArray(body.keywords) ? body.keywords.map(String) : [],
      };

      const feedback = evaluateAnswer(text, {
        limitWords: prompt.limitWords,
        directive: prompt.directive,
        expectedKeywords: prompt.keywords,
      });

      const id = uid("aw");
      await run(
        `INSERT INTO writing_submissions(id, user_id, exam_id, prompt, directive, limit_words, text, word_count, overall, feedback, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        user.id,
        body.examId ?? null,
        prompt.prompt,
        prompt.directive,
        prompt.limitWords,
        text,
        feedback.wordCount,
        feedback.overall,
        toJson(feedback),
        now(),
      );
      await touchStreak(user.id, 6);

      return {
        id,
        prompt: { id: prompt.id, text: prompt.prompt, subject: prompt.subject, topic: prompt.topic, directive: prompt.directive, limitWords: prompt.limitWords, marks: prompt.marks },
        feedback,
        disclaimer:
          "Rubric-based, AI-assisted feedback. It measures structure, coverage and length — not an examiner's judgement. Use it to iterate, then get a mentor to review the final answer.",
        next: [
          feedback.fixes[0] ? { label: feedback.fixes[0], kind: "fix" } : null,
          { label: "Try the same prompt again with the fixes", kind: "retry" },
          { label: "Read the linked chapter and note 3 data points", kind: "study" },
        ].filter(Boolean),
      };
    }),
  );
}
