"use client";

export type Prefs = {
  theme: "light" | "dark" | "system";
  fontSize: "sm" | "md" | "lg" | "xl";
  reducedMotion: boolean;
  lowData: boolean;
};

export const DEFAULT_PREFS: Prefs = { theme: "system", fontSize: "md", reducedMotion: false, lowData: false };
const KEY = "studyai:prefs";
let mediaBound = false;

export function readPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      theme: ["light", "dark", "system"].includes(raw.theme) ? raw.theme : "system",
      fontSize: ["sm", "md", "lg", "xl"].includes(raw.fontSize) ? raw.fontSize : "md",
      reducedMotion: Boolean(raw.reducedMotion),
      lowData: Boolean(raw.lowData),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Prefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage may be blocked in private mode */
  }
  applyPrefs(prefs);
}

export function applyPrefs(prefs: Prefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const resolve = () => {
    if (prefs.theme === "system") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return prefs.theme;
  };
  root.dataset.theme = resolve();
  root.dataset.fontsize = prefs.fontSize;
  if (prefs.reducedMotion) root.dataset.motion = "reduced";
  else delete root.dataset.motion;
  if (prefs.lowData) root.dataset.data = "low";
  else delete root.dataset.data;

  if (prefs.theme === "system" && !mediaBound) {
    mediaBound = true;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", () => {
      const current = readPrefs();
      if (current.theme === "system") {
        document.documentElement.dataset.theme = mq.matches ? "dark" : "light";
      }
    });
  }
}
