"use client";

import { useEffect } from "react";
import { fetchMe } from "@/lib/client";
import { applyPrefs, DEFAULT_PREFS, readPrefs, savePrefs } from "@/lib/prefs";

/** Applies saved appearance, syncs account preferences, registers the worker. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    applyPrefs(readPrefs());

    fetchMe().then((me) => {
      if (!me) return;
      const s = me.user.settings ?? {};
      const prefs = {
        theme: ["light", "dark", "system"].includes(s.theme) ? s.theme : DEFAULT_PREFS.theme,
        fontSize: ["sm", "md", "lg", "xl"].includes(s.fontSize) ? s.fontSize : DEFAULT_PREFS.fontSize,
        reducedMotion: Boolean(s.reducedMotion),
        lowData: Boolean(s.lowData),
      };
      savePrefs(prefs);
    });

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const register = () => {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          /* the app works without a service worker */
        });
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }
  }, []);

  return <>{children}</>;
}
