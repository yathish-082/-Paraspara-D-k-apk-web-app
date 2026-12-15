/** Text extraction for every supported upload type. */
import path from "node:path";

export type ExtractResult = {
  text: string;
  pageCount: number;
  title?: string;
  note?: string;
  needsTranscript?: boolean;
};

const clean = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();

export async function extractPdf(buffer: Buffer): Promise<ExtractResult> {
  const mod: any = await import("pdf-parse/lib/pdf-parse.js");
  const parse = mod.default ?? mod;
  const data = await parse(buffer);
  const text = clean(String(data.text ?? ""));
  return {
    text,
    pageCount: Number(data.numpages ?? 0) || Math.max(1, Math.ceil(text.length / 2200)),
    note: text.length < 40 ? "This PDF looks scanned (no selectable text). Paste or type the text to use AI features." : undefined,
  };
}

export async function extractDocx(buffer: Buffer): Promise<ExtractResult> {
  const mammoth: any = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  const text = clean(String(result.value ?? ""));
  return { text, pageCount: Math.max(1, Math.ceil(text.length / 2200)) };
}

export async function extractPptx(buffer: Buffer): Promise<ExtractResult> {
  const JSZip: any = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/(\d+)/)?.[1] ?? 0) - Number(b.match(/(\d+)/)?.[1] ?? 0));
  const slides: string[] = [];
  for (const file of slideFiles) {
    const xml = await zip.files[file].async("string");
    const texts = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]));
    if (texts.length) slides.push(`Slide ${slides.length + 1}\n${texts.join("\n")}`);
  }
  return { text: clean(slides.join("\n\n")), pageCount: Math.max(1, slideFiles.length) };
}

function decodeXml(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export function htmlToText(html: string): { title: string; text: string } {
  const title = decodeXml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "");
  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  body = clean(body.replace(/[ \t]{2,}/g, " "));
  return { title, text: body };
}

export async function extractUrl(url: string): Promise<ExtractResult & { title: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "ParasparaDiksha/1.0 (student study tool)" },
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`Could not fetch the page (${res.status}).`);
    const html = await res.text();
    const { title, text } = htmlToText(html);
    const trimmed = clean(text);
    return {
      title: title || url,
      text: trimmed,
      pageCount: Math.max(1, Math.ceil(trimmed.length / 2200)),
      note: trimmed.length < 200 ? "Very little readable text was found on that page. Try pasting the article instead." : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function extractYoutube(url: string): Promise<ExtractResult & { title: string }> {
  let title = "YouTube lecture";
  let author = "";
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { headers: { accept: "application/json" } });
    if (res.ok) {
      const data: any = await res.json();
      title = data.title ?? title;
      author = data.author_name ?? "";
    }
  } catch {
    /* offline: keep the generic title */
  }
  return {
    title,
    text: "",
    pageCount: 0,
    needsTranscript: true,
    note: `“${title}”${author ? ` by ${author}` : ""}. Transcripts are not downloaded automatically. Paste the transcript or your notes from the video and Paraspara Dīkṣā will build summaries, cards and quizzes from them.`,
  };
}

export function extractFromFilename(filename: string): "pdf" | "docx" | "pptx" | "image" | "text" {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") return "pdf";
  if (ext === ".docx" || ext === ".doc") return "docx";
  if (ext === ".pptx") return "pptx";
  if ([".png", ".jpg", ".jpeg", ".webp", ".heic", ".bmp"].includes(ext)) return "image";
  return "text";
}

export async function extractFile(buffer: Buffer, filename: string): Promise<ExtractResult> {
  const kind = extractFromFilename(filename);
  if (kind === "pdf") return extractPdf(buffer);
  if (kind === "docx") return extractDocx(buffer);
  if (kind === "pptx") return extractPptx(buffer);
  if (kind === "image") {
    return {
      text: "",
      pageCount: 1,
      needsTranscript: true,
      note: "Handwritten notes need a transcript before AI can read them. Type or paste the text of the page — it takes about a minute and everything else is automatic.",
    };
  }
  return { text: clean(buffer.toString("utf8")), pageCount: 1 };
}

export const isYoutube = (url: string) => /(?:youtube\.com|youtu\.be)\//i.test(url);
export const isHttp = (url: string) => /^https?:\/\//i.test(url);
