import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { ArrowRight, CheckIcon, DownloadIcon, OfflineIcon, ShieldIcon, WarningIcon } from "@/components/icons";

export const metadata = {
  title: "Download Paraspara Dīkṣā · StudyAI",
  description: "Install the Paraspara Dīkṣā Android app (APK) on your phone.",
};

const APK = "/Paraspara-Diksha.apk";
const GITHUB_APK = "https://raw.githubusercontent.com/yathish-082/-Paraspara-D-k-apk-web-app/main/Paraspara-Diksha-debug.apk";
const GOFILE_APK = "https://gofile.io/d/ka2qv7Eq";

function apkSizeKb(): number | null {
  try {
    return Math.round(fs.statSync(path.join(process.cwd(), "public", "Paraspara-Diksha.apk")).size / 1024);
  } catch {
    return null;
  }
}

const steps = [
  "Open this page on your Android phone and tap Download.",
  "When Chrome asks, allow installs from this source (Settings → Install unknown apps).",
  "Open the downloaded Paraspara-Diksha.apk and tap Install. Android 7 or newer.",
  "Open the app and enter your StudyAI server address once (for example http://192.168.0.114:3000 on the same Wi-Fi, or the deployed https URL). It is saved for next time.",
];

export default function DownloadPage() {
  const kb = apkSizeKb();
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-surface/90">
        <div className="container-app flex h-16 items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-brand-ink">
            <ShieldIcon size={19} />
          </span>
          <span className="font-display text-lg font-bold">StudyAI</span>
          <nav className="ml-auto flex items-center gap-2">
            <Link href="/" className="btn-ghost btn-sm">Home</Link>
            <Link href="/signin" className="btn-outline btn-sm">
              Open web app <ArrowRight size={15} />
            </Link>
          </nav>
        </div>
      </header>

      <main id="main" className="container-app max-w-3xl space-y-5 py-8">
        <section className="card flex flex-col items-center gap-4 p-6 text-center sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-paraspara-512.png" alt="Paraspara Dīkṣā emblem" className="h-24 w-24 rounded-3xl shadow-sm" />
          <div>
            <p className="chip chip-accent mx-auto mb-2">
              <ShieldIcon size={14} /> Android app
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">Paraspara Dīkṣā</h1>
            <p className="mt-2 text-sm leading-6 text-ink2">
              The StudyAI companion for your phone. Trust · Commitment · Everything.
            </p>
            <p className="mt-1 text-xs text-ink3">
              {kb ? `~${kb} KB` : "~250 KB"} · Android 7+ · arm64, armv7 and x86_64 · no Play Store needed
            </p>
          </div>
          <a href={APK} download="Paraspara-Diksha.apk" className="btn-primary w-full max-w-sm justify-center text-base">
            <DownloadIcon size={19} /> Download APK
          </a>
          <p className="text-[0.6875rem] leading-5 text-ink3">
            If the button does not work, use the{" "}
            <a href={GOFILE_APK} className="font-semibold text-brand underline">Gofile mirror</a>
            {" "}or the <a href={GITHUB_APK} className="font-semibold text-brand underline">GitHub mirror</a>.
          </p>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-display text-lg font-bold">Install in four steps</h2>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={s} className="flex items-start gap-2.5 text-sm leading-6 text-ink2">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <section className="card space-y-1.5 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold"><CheckIcon size={15} className="text-good" /> What you get</h3>
            <p className="text-xs leading-5 text-ink3">
              The full StudyAI web app in a native shell: notes, cards, mocks, planner and progress, with file uploads working from the phone.
            </p>
          </section>
          <section className="card space-y-1.5 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold"><OfflineIcon size={15} className="text-brand" /> Needs the server once</h3>
            <p className="text-xs leading-5 text-ink3">
              The APK is a shell: your study data lives on the StudyAI server. On first open, enter the server address; the app retries gracefully when it cannot reach it.
            </p>
          </section>
        </div>

        <section className="flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-xs leading-5 text-warn">
          <WarningIcon size={16} className="mt-0.5 shrink-0" />
          <p>
            This build is debug-signed and is meant for your own phone. Android may show “unsafe app” warnings for sideloaded
            APKs - that is expected when installing outside the Play Store.
          </p>
        </section>
      </main>
    </div>
  );
}
