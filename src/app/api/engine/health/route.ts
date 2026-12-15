/**
 * Engine health: shows which polyglot services are really running.
 * The app always works with the TypeScript engines; Java/C++ are accelerators.
 */
import { api } from "@/lib/api";
import { getFlag } from "@/lib/db";

export const dynamic = "force-dynamic";

async function probe(
  url: string,
  path = "/health",
): Promise<{ ok: boolean; ms: number; detail?: any; error?: string }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const res = await fetch(url.replace(/\/$/, "") + path, { signal: controller.signal, cache: "no-store" });
    const ms = Date.now() - started;
    if (!res.ok) return { ok: false, ms, error: `HTTP ${res.status}` };
    const detail = await res.json().catch(() => ({}));
    return { ok: true, ms, detail };
  } catch (err) {
    return { ok: false, ms: Date.now() - started, error: err instanceof Error ? err.message : "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  return api(async () => {
    const javaUrl = process.env.JAVA_ENGINE_URL ?? "http://127.0.0.1:8081";
    const nativeUrl = process.env.NATIVE_ENGINE_URL ?? "http://127.0.0.1:8082";
    const [java, native] = await Promise.all([
      probe(javaUrl),
      process.env.NATIVE_ENGINE_URL
        ? probe(nativeUrl)
        : Promise.resolve<{ ok: boolean; ms: number; detail?: any; error?: string }>({ ok: false, ms: 0, error: "not configured" }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      node: {
        version: process.version,
        role: "Runtime, SQLite store, extraction, study engines and all API routes",
        healthy: true,
        database: "node:sqlite",
      },
      typescript: {
        role: "Next.js/React UI + API, scoring, SM-2, planner, quiz generation",
        healthy: true,
        mode: "always on",
      },
      java: {
        role: "Scoring, rank and mastery microservice",
        url: javaUrl,
        healthy: java.ok,
        latencyMs: java.ms,
        detail: java.detail ?? null,
        error: java.error ?? null,
        fallback: "TypeScript scoring engine (src/lib/engine/score.ts)",
      },
      cpp: {
        role: "Native SM-2 + score core for the Android APK (JNI) and optional CLI",
        url: nativeUrl,
        healthy: native.ok,
        latencyMs: native.ms,
        detail: native.detail ?? null,
        error: native.error ?? null,
        fallback: "TypeScript SM-2 engine (src/lib/engine/srs.ts)",
      },
      swift: {
        role: "iOS companion kit (models, API client, SRS parity, XCTests)",
        healthy: false,
        detail: "Ships as Swift source; it cannot compile into an Android APK.",
        fallback: "Web app on iOS Safari + PWA install",
      },
      aiProvider: await getFlag("ai_provider", process.env.OPENAI_API_KEY ? "openai" : "local-engine"),
      verification: {
        pyqLoaded: await getFlag("pyq_import", "on") === "on",
        note: "Practice questions are authored and labelled. Official PYQs enter only through Admin → PYQ import with a source URL.",
      },
    };
  });
}
