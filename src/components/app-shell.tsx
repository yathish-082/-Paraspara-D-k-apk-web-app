"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { invalidateMe, post, relative, useApi, useMe, cn } from "@/lib/client";
import {
  BookIcon, CardsIcon, ChartIcon, FlameIcon, HomeIcon, InfoIcon, LogoutIcon, MenuIcon, MessageIcon,
  SettingsIcon, ShieldIcon, SparklesIcon, TargetIcon, UserIcon, CalendarIcon, NoteIcon,
  UsersIcon, OfflineIcon, BoltIcon, MapIcon, DownloadIcon,
} from "./icons";
import { EmptyState, Sheet, Skeleton } from "./ui";

type NavItem = { href: string; label: string; icon: (p: { size?: number }) => ReactNode; badge?: number };

const primary: NavItem[] = [
  { href: "/home", label: "Home", icon: HomeIcon },
  { href: "/library", label: "Library", icon: BookIcon },
  { href: "/practice", label: "Practice", icon: CardsIcon },
  { href: "/mocks", label: "Mocks", icon: TargetIcon },
  { href: "/progress", label: "Progress", icon: ChartIcon },
];

const secondary: NavItem[] = [
  { href: "/planner", label: "Planner", icon: CalendarIcon },
  { href: "/syllabus", label: "Syllabus", icon: MapIcon },
  { href: "/current-affairs", label: "Current affairs", icon: BoltIcon },
  { href: "/answer-writing", label: "Answer writing", icon: NoteIcon },
  { href: "/community", label: "Community", icon: UsersIcon },
];

function isActive(pathname: string, href: string) {
  if (href === "/home") return pathname === "/home";
  return pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({
  children,
  active,
  title,
  wide,
}: {
  children: ReactNode;
  active?: string;
  title?: string;
  wide?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, loading, reload } = useMe();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const notifications = useApi<{ notifications: any[]; unread: number }>(bellOpen ? "/api/notifications" : null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const logout = async () => {
    try {
      await post("/api/auth/logout");
    } catch {
      /* ignore */
    }
    invalidateMe();
    router.replace("/");
  };

  const markAll = async () => {
    await post("/api/notifications", {}).catch(() => {});
    notifications.reload();
    reload();
  };

  return (
    <div className="min-h-dvh bg-bg">
      {!online ? (
        <div className="bg-warn-soft px-4 py-1.5 text-center text-xs font-semibold text-warn">
          You are offline. Saved pages and downloaded materials still open; new answers will sync when you reconnect.
        </div>
      ) : null}
      <div className="mx-auto flex w-full max-w-[1280px]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-surface px-3 py-4 lg:flex">
          <Link href={me ? "/home" : "/"} className="mb-5 flex items-center gap-2.5 px-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-brand-ink">
              <SparklesIcon size={19} />
            </span>
            <span>
              <span className="block font-display text-[1.05rem] font-bold leading-tight">StudyAI</span>
              <span className="block text-[0.6875rem] font-semibold text-ink3">Study smarter, not longer</span>
            </span>
          </Link>

          <nav className="space-y-0.5" aria-label="Main">
            {primary.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn("sidebar-link", isActive(pathname, item.href) && "sidebar-link-active")}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                >
                  <Icon size={19} /> {item.label}
                  {item.href === "/practice" && me?.dueCards ? (
                    <span className="ml-auto rounded-full bg-brand px-1.5 py-0.5 text-[0.625rem] font-bold text-brand-ink">{me.dueCards}</span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="my-3 h-px bg-line" />
          <nav className="space-y-0.5" aria-label="More">
            {secondary.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn("sidebar-link", isActive(pathname, item.href) && "sidebar-link-active")}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                >
                  <Icon size={19} /> {item.label}
                </Link>
              );
            })}
            {me?.user.role === "admin" || me?.user.role === "owner" ? (
              <Link href="/admin" className={cn("sidebar-link", isActive(pathname, "/admin") && "sidebar-link-active")}>
                <ShieldIcon size={19} /> {me.user.role === "owner" ? "Control" : "Admin"}
              </Link>
            ) : null}
            <a href="/Paraspara-Diksha.apk" download="Paraspara-Diksha.apk" className="sidebar-link">
              <DownloadIcon size={19} /> Download APK
            </a>
          </nav>

          <div className="mt-auto space-y-2 pt-4">
            {me?.profile ? (
              <div className="rounded-xl border border-line bg-surface2 p-3">
                <div className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink3">{me.profile.exam?.short ?? me.profile.exam_name}</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-display text-xl font-bold tabular-nums">{me.profile.daysLeft ?? "—"}</span>
                  <span className="text-xs text-ink2">days left</span>
                </div>
                <Link href="/planner" className="mt-1 inline-block text-[0.75rem] font-bold text-brand">
                  Open plan →
                </Link>
              </div>
            ) : null}
            <Link href="/profile" className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-surface2">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft font-display text-sm font-bold text-brand">
                {(me?.user.name ?? "S").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{loading ? "Loading…" : me?.user.name ?? "Student"}</span>
                <span className="block text-[0.6875rem] font-semibold uppercase tracking-wide text-ink3">
                  {me?.user.plan === "pro" ? "Pro" : "Free"} · {me?.streak.xp ?? 0} XP
                </span>
              </span>
              <SettingsIcon size={17} />
            </Link>
            <button type="button" onClick={logout} className="sidebar-link w-full">
              <LogoutIcon size={19} /> Sign out
            </button>
          </div>
        </aside>

        {/* Mobile top bar + desktop top strip */}
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur lg:bg-surface/80">
            <div className="flex h-14 items-center gap-2 px-3 sm:px-5 lg:h-16">
              <button type="button" className="rounded-lg p-2 text-ink2 hover:bg-surface2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
                <MenuIcon size={22} />
              </button>
              <Link href={me ? "/home" : "/"} className="flex items-center gap-2 lg:hidden">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-brand-ink">
                  <SparklesIcon size={16} />
                </span>
                <span className="font-display text-base font-bold">StudyAI</span>
              </Link>

              <div className="hidden min-w-0 items-center gap-2 lg:flex">
                <h2 className="truncate font-display text-lg font-bold">{title ?? pageTitle(pathname)}</h2>
                {me?.profile ? (
                  <span className="hidden truncate text-sm text-ink3 xl:inline">· {me.profile.exam_name}</span>
                ) : null}
              </div>

              <div className="ml-auto flex items-center gap-1.5">
                {me?.profile ? (
                  <span className="hidden items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink sm:inline-flex">
                    <CalendarIcon size={13} /> {me.profile.daysLeft}d left
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2.5 py-1 text-xs font-bold text-ink2" title="Current streak">
                  <FlameIcon size={13} className="text-accent" /> {me?.streak.current ?? 0}
                </span>
                <button
                  type="button"
                  className="relative rounded-lg p-2 text-ink2 hover:bg-surface2"
                  onClick={() => setBellOpen(true)}
                  aria-label={`Notifications${me?.unread ? `, ${me.unread} unread` : ""}`}
                >
                  <MessageIcon size={20} />
                  {me?.unread ? (
                    <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[0.625rem] font-bold text-white">
                      {me.unread}
                    </span>
                  ) : null}
                </button>
                <Link href="/profile" className="ml-0.5 grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand" aria-label="Profile">
                  {(me?.user.name ?? "S").slice(0, 1).toUpperCase()}
                </Link>
              </div>
            </div>
          </header>

          <main id="main" className={cn("px-3 pb-24 pt-4 sm:px-5 lg:pb-10 lg:pt-6", wide ? "max-w-none" : "mx-auto max-w-[1000px]")}>
            {loading ? (
              <div className="space-y-4">
                <Skeleton className="h-8 w-1/2" />
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : !me ? (
              <div className="card p-6 text-center">
                <h2 className="font-display text-xl font-bold">Your session ended</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-ink2">
                  Sign in again to pick up exactly where you left off. Your materials, cards and attempts are saved.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Link href="/signin" className="btn-primary">Sign in</Link>
                  <Link href="/" className="btn-outline">Home</Link>
                </div>
              </div>
            ) : (
              <>
                {!me.user.onboarded && pathname !== "/onboarding" ? (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3">
                    <p className="text-sm font-semibold text-brand">Finish set-up to unlock your adaptive plan and mock centre.</p>
                    <Link href="/onboarding" className="btn-sm btn-primary">Finish set-up</Link>
                  </div>
                ) : null}
                {me.user.guest ? (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3">
                    <p className="text-sm font-semibold text-accent-ink">
                      Guest mode: one full quiz, everything else saved locally. Create an account to keep your progress.
                    </p>
                    <Link href="/signin?mode=signup" className="btn-sm btn-accent">Save my progress</Link>
                  </div>
                ) : null}
                {children}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav className="bottomnav lg:hidden" aria-label="Primary">
        <div className="mx-auto grid max-w-[560px] grid-cols-5">
          {primary.map((item) => {
            const Icon = item.icon;
            const activeNow = active ? active === item.href.replace("/", "") : isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[0.6875rem] font-semibold",
                  activeNow ? "text-brand" : "text-ink3",
                )}
                aria-current={activeNow ? "page" : undefined}
              >
                <Icon size={22} />
                {item.label}
                {item.href === "/practice" && me?.dueCards ? (
                  <span className="absolute right-[22%] top-0.5 h-2 w-2 rounded-full bg-accent" />
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile menu sheet */}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <nav className="grid grid-cols-2 gap-2">
          {[...primary, ...secondary].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-semibold hover:bg-surface2"
              >
                <Icon size={18} /> {item.label}
              </Link>
            );
          })}
          <Link href="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-semibold">
            <UserIcon size={18} /> Profile
          </Link>
          <Link href="/offline" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-semibold">
            <OfflineIcon size={18} /> Offline
          </Link>
          <a href="/Paraspara-Diksha.apk" download="Paraspara-Diksha.apk" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-semibold">
            <DownloadIcon size={18} /> Download APK
          </a>
          {me?.user.role === "admin" || me?.user.role === "owner" ? (
            <Link href="/admin" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-semibold">
              <ShieldIcon size={18} /> {me.user.role === "owner" ? "Control" : "Admin"}
            </Link>
          ) : null}
        </nav>
        <div className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
          <span className="text-sm text-ink2">{me?.user.email ?? "Guest session"}</span>
          <button type="button" onClick={logout} className="btn-xs btn-outline">
            <LogoutIcon size={14} /> Sign out
          </button>
        </div>
      </Sheet>

      {/* Notifications */}
      <Sheet open={bellOpen} onClose={() => setBellOpen(false)} title="Notifications">
        {notifications.loading ? (
          <div className="space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
        ) : !notifications.data?.notifications.length ? (
          <EmptyState icon={<InfoIcon size={22} />} title="Nothing new" body="Plan reminders, weekly reports and result summaries land here." />
        ) : (
          <div className="space-y-2">
            {notifications.data.notifications.map((n) => (
              <div key={n.id} className={cn("rounded-xl border p-3", n.read ? "border-line bg-surface" : "border-brand/30 bg-brand-soft/40")}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold">{n.title}</p>
                  <span className="shrink-0 text-[0.6875rem] text-ink3">{relative(n.created_at)}</span>
                </div>
                {n.body ? <p className="mt-0.5 text-xs text-ink2">{n.body}</p> : null}
              </div>
            ))}
            <button type="button" onClick={markAll} className="btn-outline w-full btn-sm">Mark all read</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function pageTitle(pathname: string) {
  if (pathname.startsWith("/home")) return "Today";
  if (pathname.startsWith("/library")) return "Library";
  if (pathname.startsWith("/practice")) return "Practice";
  if (pathname.startsWith("/mocks")) return "Mock Test Centre";
  if (pathname.startsWith("/progress")) return "Progress";
  if (pathname.startsWith("/planner")) return "Planner";
  if (pathname.startsWith("/syllabus")) return "Syllabus";
  if (pathname.startsWith("/current-affairs")) return "Current affairs";
  if (pathname.startsWith("/answer-writing")) return "Answer writing";
  if (pathname.startsWith("/community")) return "Community";
  if (pathname.startsWith("/profile")) return "Profile";
  if (pathname.startsWith("/admin")) return "Admin";
  if (pathname.startsWith("/attempt")) return "Attempt review";
  return "StudyAI";
}
