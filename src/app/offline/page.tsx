"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, EmptyState, ErrorNote, PageSkeleton, Pill, Stat, useFlash } from "@/components/ui";
import {
  ArrowRight, BookIcon, CheckIcon, DownloadIcon, InfoIcon, LanguagesIcon, MoonIcon, OfflineIcon, RefreshIcon,
  SettingsIcon, SunIcon, TrashIcon, WarningIcon,
} from "@/components/icons";
import { ApiError, fmtDate, patch, useApi, cn } from "@/lib/client";
import { DEFAULT_PREFS, readPrefs, savePrefs, type Prefs } from "@/lib/prefs";

type Material = {
  id: string;
  title: string;
  kind: string;
  subject: string | null;
  word_count: number | null;
  page_count: number | null;
  offline: number;
  created_at: string;
  cardCount: number;
};

type LibraryPayload = { materials: Material[]; total: number };

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function OfflinePage() {
  return (
    <AppShell title="Offline & app">
      <Offline />
    </AppShell>
  );
}

function Offline() {
  const library = useApi<LibraryPayload>("/api/materials");
  const flash = useFlash();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [online, setOnline] = useState(true);
  const [swState, setSwState] = useState<"unsupported" | "unregistered" | "active" | "waiting">("unregistered");
  const [storage, setStorage] = useState<{ used: number; quota: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setPrefs(readPrefs());
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) setSwState("unregistered");
        else if (reg.active) setSwState("active");
        else setSwState("waiting");
      }).catch(() => setSwState("unsupported"));
    } else {
      setSwState("unsupported");
    }

    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then((est) => setStorage({ used: est.usage ?? 0, quota: est.quota ?? 0 })).catch(() => {});
    }

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  const applyPrefs = async (next: Partial<Prefs>) => {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    savePrefs(merged);
    try {
      await patch("/api/settings", {
        settings: {
          theme: merged.theme,
          fontSize: merged.fontSize,
          reducedMotion: merged.reducedMotion,
          lowData: merged.lowData,
        },
      });
    } catch {
      /* local prefs still apply; server sync is a bonus */
    }
  };

  const install = async () => {
    if (!installPrompt) {
      flash.show("Use your browser menu → “Install app” or “Add to Home screen”. The button appears when the browser offers it.", "info");
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        flash.show("Installed. Open Paraspara Dīkṣā from your home screen — it launches full screen.");
      } else {
        flash.show("Install cancelled. You can install any time from this page.", "info");
      }
    } finally {
      setInstallPrompt(null);
    }
  };

  const toggleDownload = async (m: Material) => {
    setBusy(m.id);
    try {
      await patch(`/api/materials/${m.id}`, { offline: !m.offline });
      flash.show(m.offline ? `“${m.title}” removed from offline downloads.` : `“${m.title}” saved for offline reading.`);
      library.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "Could not change that download.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const downloadAll = async (list: Material[]) => {
    setBusy("all");
    let done = 0;
    for (const m of list) {
      if (m.offline) continue;
      try {
        await patch(`/api/materials/${m.id}`, { offline: true });
        done += 1;
      } catch {
        /* keep going */
      }
    }
    setBusy(null);
    library.reload();
    flash.show(done ? `${done} material${done === 1 ? "" : "s"} marked for offline reading.` : "Everything is already available offline.", done ? "info" : "info");
  };

  if (library.loading) return <PageSkeleton />;
  const materials = library.data?.materials ?? [];
  const downloaded = materials.filter((m) => m.offline);
  const notDownloaded = materials.filter((m) => !m.offline);
  const wordsOffline = downloaded.reduce((s, m) => s + (m.word_count ?? 0), 0);
  const usedMb = storage ? storage.used / (1024 * 1024) : null;
  const quotaMb = storage ? storage.quota / (1024 * 1024) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Offline & app</h1>
          <p className="mt-0.5 text-sm text-ink2">
            Install Paraspara Dīkṣā, keep chapters on the phone, and stay light on data. Built for a slow train and a small data pack.
          </p>
        </div>
        <Pill tone={online ? "good" : "warn"}>{online ? "Online" : "Offline"}</Pill>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Installed" value={installed ? "Yes" : installPrompt ? "Ready" : "No"} hint={installed ? "home-screen app" : "tap install"} tone={installed ? "good" : "default"} icon={<DownloadIcon size={16} />} />
        <Stat label="Offline chapters" value={downloaded.length} hint={`${notDownloaded.length} not saved`} tone="brand" icon={<OfflineIcon size={16} />} />
        <Stat label="Offline words" value={wordsOffline.toLocaleString("en-IN")} hint="readable on a plane" icon={<BookIcon size={16} />} />
        <Stat label="Cache used" value={usedMb != null ? `${usedMb.toFixed(1)} MB` : "—"} hint={quotaMb != null ? `of ~${Math.round(quotaMb)} MB available` : "unknown"} icon={<SettingsIcon size={16} />} />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-brand">
        <InfoIcon size={17} className="mt-0.5 shrink-0" />
        <p>
          Downloaded materials, saved pages and your flashcard queue keep working with no signal. New answers and reviews sync the
          next time the phone is online. Nothing you write offline is lost.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-brand-ink"><DownloadIcon size={20} /></span>
                <div>
                  <h2 className="font-display text-base font-bold">Install the app</h2>
                  <p className="text-xs text-ink3">Full screen, home-screen icon, faster launches. No Play Store, no 60 MB download.</p>
                </div>
              </div>
              <Pill tone={installed ? "good" : "neutral"}>{installed ? "Installed" : "Progressive web app"}</Pill>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {[
                ["Android / Chrome", "Menu → Install app", "Installs the APK shell or PWA"],
                ["iPhone / Safari", "Share → Add to Home Screen", "Opens like a native app"],
                ["Desktop", "Address-bar install icon", "Separate window, offline ready"],
              ].map(([k, v, h]) => (
                <div key={k} className="rounded-xl border border-line bg-surface2 p-2.5">
                  <p className="text-xs font-bold">{k}</p>
                  <p className="mt-0.5 text-[0.6875rem] font-semibold text-brand">{v}</p>
                  <p className="mt-0.5 text-[0.625rem] text-ink3">{h}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className="btn-primary btn-sm" onClick={install} disabled={installed}>
                <DownloadIcon size={15} /> {installed ? "Already installed" : "Install now"}
              </button>
              <span className="text-[0.6875rem] text-ink3">
                Service worker:{" "}
                <b className={swState === "active" ? "text-good" : swState === "unsupported" ? "text-bad" : "text-warn"}>
                  {swState === "active" ? "active" : swState === "unsupported" ? "not supported" : swState === "waiting" ? "installing" : "registers in production build"}
                </b>
              </span>
            </div>
          </Card>

          <Card>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold">Offline downloads</h2>
                <p className="text-xs text-ink3">Saved chapters open without a connection. Text only — no images, so it stays small.</p>
              </div>
              {notDownloaded.length ? (
                <button type="button" className="btn-sm btn-outline" onClick={() => downloadAll(notDownloaded)} disabled={busy !== null}>
                  <DownloadIcon size={14} /> {busy === "all" ? "Saving…" : "Save all"}
                </button>
              ) : null}
            </div>

            {!materials.length ? (
              <EmptyState
                icon={<BookIcon size={24} />}
                title="Nothing in your library yet"
                body="Upload a PDF, paste notes, or add a YouTube lecture. Then come back and mark it for offline reading."
                action={{ label: "Open library", href: "/library" }}
                secondary={{ label: "Back home", href: "/home" }}
              />
            ) : (
              <div className="space-y-1.5">
                {materials.map((m) => (
                  <div key={m.id} className={cn("flex items-center gap-2.5 rounded-xl border px-3 py-2.5", m.offline ? "border-good/40 bg-good-soft/40" : "border-line")}>
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", m.offline ? "bg-good-soft text-good" : "bg-surface2 text-ink3")}>
                      {m.offline ? <CheckIcon size={16} /> : <BookIcon size={16} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/library/${m.id}`} className="block truncate text-sm font-semibold hover:text-brand">{m.title}</Link>
                      <p className="truncate text-[0.625rem] text-ink3">
                        {m.subject ?? m.kind.toUpperCase()} · {(m.word_count ?? 0).toLocaleString("en-IN")} words{m.page_count ? ` · ${m.page_count} pages` : ""} · {m.cardCount} cards
                      </p>
                    </div>
                    <button
                      type="button"
                      className={cn("btn-xs shrink-0", m.offline ? "btn-outline" : "btn-primary")}
                      onClick={() => toggleDownload(m)}
                      disabled={busy === m.id || busy === "all"}
                    >
                      {busy === m.id ? "…" : m.offline ? <><TrashIcon size={12} /> Remove</> : <><DownloadIcon size={12} /> Save</>}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">
              Offline reading includes summaries, key points, notes, flashcards and the Ask-the-document index. The original file stays on the
              server; the app keeps the extracted text.
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Saved on this device</h2>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                ["Materials", downloaded.length, "chapters"],
                ["Cards queued", downloaded.reduce((s, m) => s + m.cardCount, 0), "in the offline deck"],
                ["Words", wordsOffline.toLocaleString("en-IN"), "extracted text"],
              ].map(([k, v, h]) => (
                <div key={k as string} className="rounded-xl border border-line bg-surface2 p-2.5">
                  <p className="text-[0.625rem] font-bold uppercase tracking-wide text-ink3">{k}</p>
                  <p className="font-display text-lg font-bold tabular-nums">{v}</p>
                  <p className="text-[0.625rem] text-ink3">{h}</p>
                </div>
              ))}
            </div>
            {!downloaded.length ? (
              <p className="mt-2 text-xs text-ink3">
                Nothing saved for offline reading yet. Save one chapter before your next commute and you will not need a signal.
              </p>
            ) : null}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-display text-base font-bold">Data & appearance</h2>
            <div className="divide-y divide-line rounded-xl border border-line">
              <div className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Low-data mode</p>
                  <p className="text-[0.6875rem] text-ink3">Lighter requests, no heavy assets. Good on 2G/3G.</p>
                </div>
                <Toggle checked={prefs.lowData} onChange={(v) => applyPrefs({ lowData: v })} label="Low-data mode" />
              </div>
              <div className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Reduce motion</p>
                  <p className="text-[0.6875rem] text-ink3">Removes animations and smooth scrolling.</p>
                </div>
                <Toggle checked={prefs.reducedMotion} onChange={(v) => applyPrefs({ reducedMotion: v })} label="Reduce motion" />
              </div>
            </div>

            <div className="mt-3">
              <span className="label">Theme</span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: "light" as const, label: "Light", Icon: SunIcon },
                  { id: "dark" as const, label: "Dark", Icon: MoonIcon },
                  { id: "system" as const, label: "System", Icon: SettingsIcon },
                ]).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={cn("option justify-center py-2.5 text-sm", prefs.theme === t.id && "option-selected")}
                    onClick={() => applyPrefs({ theme: t.id })}
                    aria-pressed={prefs.theme === t.id}
                  >
                    <t.Icon size={15} /> {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3">
              <span className="label">Text size</span>
              <div className="flex flex-wrap gap-1.5">
                {(["sm", "md", "lg", "xl"] as const).map((f) => (
                  <button key={f} type="button" className={cn("chip", prefs.fontSize === f && "chip-active")} onClick={() => applyPrefs({ fontSize: f })} aria-pressed={prefs.fontSize === f}>
                    {f === "sm" ? "Small" : f === "md" ? "Default" : f === "lg" ? "Large" : "Extra large"}
                  </button>
                ))}
              </div>
            </div>

            <Link href="/profile" className="btn-sm btn-outline mt-3 w-full">
              <LanguagesIcon size={14} /> Language & account settings <ArrowRight size={13} />
            </Link>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><WarningIcon size={16} /> What works offline</h2>
            <ul className="space-y-2 text-sm text-ink2">
              {[
                ["Works fully offline", "Saved chapters, notes, flashcards, saved pages, the focus timer."],
                ["Works but queues", "Quiz answers, card reviews, planner ticks — synced on reconnect."],
                ["Needs a connection", "Uploads, OCR, new AI generation, mock submission, payments."],
              ].map(([k, v]) => (
                <li key={k} className="rounded-lg bg-surface2 px-2.5 py-2">
                  <p className="text-xs font-bold">{k}</p>
                  <p className="text-[0.6875rem] leading-5 text-ink3">{v}</p>
                </li>
              ))}
            </ul>
          </Card>

          <div className="rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-xs leading-5 text-ink3">
            <p className="flex items-start gap-2">
              <RefreshIcon size={14} className="mt-0.5 shrink-0" />
              The cache holds extracted text and generated study material, never your password. Clearing site data in the browser removes it
              and you can re-download from this page.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <Link href="/home" className="btn-ghost">Home</Link>
        <div className="flex flex-wrap gap-2">
          <Link href="/library" className="btn-outline"><BookIcon size={15} /> Library</Link>
          <Link href="/engine" className="btn-primary"><InfoIcon size={15} /> Engine & privacy <ArrowRight size={15} /></Link>
        </div>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition", checked ? "bg-brand" : "bg-line")}
    >
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}
