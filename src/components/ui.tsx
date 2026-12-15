"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronLeft, InfoIcon, WarningIcon, XIcon } from "./icons";
import Link from "next/link";

export const Skeleton = ({ className = "h-4 w-full" }: { className?: string }) => (
  <div className={`skeleton ${className}`} aria-hidden="true" />
);

export const SkeletonCard = ({ lines = 3 }: { lines?: number }) => (
  <div className="card p-4" aria-hidden="true">
    <Skeleton className="mb-3 h-5 w-2/3" />
    {Array.from({ length: lines }).map((_, i) => (
      <Skeleton key={i} className={`mb-2 h-3.5 ${i === lines - 1 ? "w-1/2" : "w-full"}`} />
    ))}
  </div>
);

export const PageSkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading">
    <Skeleton className="h-8 w-1/2" />
    <SkeletonCard lines={2} />
    <div className="grid gap-3 sm:grid-cols-2">
      <SkeletonCard lines={3} />
      <SkeletonCard lines={3} />
    </div>
  </div>
);

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  back,
}: {
  eyebrow?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: string;
}) {
  return (
    <header className="mb-5 animate-fade">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {back ? (
            <Link href={back} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink2 hover:text-ink">
              <ChevronLeft size={16} /> Back
            </Link>
          ) : null}
          {eyebrow ? <div className="mb-1 text-[0.75rem] font-bold uppercase tracking-wide text-brand">{eyebrow}</div> : null}
          <h1 className="font-display text-[1.6rem] font-bold leading-tight tracking-tight sm:text-[1.85rem]">{title}</h1>
          {subtitle ? <p className="mt-1 max-w-2xl text-sm text-ink2 sm:text-[0.9375rem]">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Card({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: any }) {
  return <Tag className={`card p-4 sm:p-5 ${className}`}>{children}</Tag>;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  secondary,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: { label: string; href?: string; onClick?: () => void };
  secondary?: { label: string; href: string };
}) {
  return (
    <div className="card flex flex-col items-center px-5 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
        {icon ?? <InfoIcon size={24} />}
      </div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {body ? <p className="mt-1.5 max-w-md text-sm text-ink2">{body}</p> : null}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {action?.href ? (
          <Link href={action.href} className="btn-primary">
            {action.label}
          </Link>
        ) : action?.onClick ? (
          <button type="button" className="btn-primary" onClick={action.onClick}>
            {action.label}
          </button>
        ) : null}
        {secondary ? (
          <Link href={secondary.href} className="btn-outline">
            {secondary.label}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function ErrorNote({ message, onRetry, detail }: { message: string; onRetry?: () => void; detail?: string | null }) {
  if (!message) return null;
  return (
    <div className="card-flat flex items-start gap-3 border-bad/40 bg-bad-soft p-4 text-sm text-ink" role="alert">
      <span className="mt-0.5 text-bad">
        <WarningIcon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{message}</p>
        {detail ? <p className="mt-0.5 break-words text-xs text-ink2">{detail}</p> : null}
        {onRetry ? (
          <button type="button" onClick={onRetry} className="mt-2 text-xs font-bold text-brand underline underline-offset-2">
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "good" | "bad" | "warn" | "brand";
  icon?: ReactNode;
}) {
  const color =
    tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : tone === "brand" ? "text-brand" : "text-ink";
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="stat-label">{label}</div>
        {icon ? <span className="text-ink3">{icon}</span> : null}
      </div>
      <div className={`mt-1 font-display text-2xl font-bold tabular-nums tracking-tight ${color}`}>{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-ink3">{hint}</div> : null}
    </div>
  );
}

export function Meter({ value, tone = "brand", label }: { value: number; tone?: "brand" | "good" | "bad" | "warn"; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const bg = tone === "good" ? "bg-good" : tone === "bad" ? "bg-bad" : tone === "warn" ? "bg-warn" : "bg-brand";
  return (
    <div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface2"
        role="progressbar"
        aria-valuenow={Math.round(v)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Progress"}
      >
        <div className={`h-full rounded-full ${bg} transition-all`} style={{ width: `${v}%` }} />
      </div>
      {label ? <div className="mt-1 flex justify-between text-[0.6875rem] font-semibold text-ink3"><span>{label}</span><span>{Math.round(v)}%</span></div> : null}
    </div>
  );
}

export function Ring({
  value,
  size = 76,
  stroke = 8,
  label,
  tone = "brand",
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: ReactNode;
  tone?: "brand" | "good" | "bad" | "warn";
}) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = tone === "good" ? "rgb(var(--good))" : tone === "bad" ? "rgb(var(--bad))" : tone === "warn" ? "rgb(var(--warn))" : "rgb(var(--brand))";
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--surface2))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-display text-sm font-bold tabular-nums">{label ?? `${Math.round(v)}%`}</div>
      </div>
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div>
      <button type="button" className="sheet-backdrop" aria-label="Close dialog" onClick={onClose} />
      <div
        className={`sheet ${wide ? "sm:mx-auto sm:mb-6 sm:max-w-2xl sm:rounded-3xl" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={id} className="font-display text-lg font-bold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-ink2 hover:bg-surface2" aria-label="Close">
            <XIcon size={18} />
          </button>
        </div>
        <div className="space-y-4">{children}</div>
        {footer ? <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className = "",
}: {
  items: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={`tabbar ${className}`} role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          onClick={() => onChange(item.id)}
          className={`tab ${value === item.id ? "tab-active" : ""}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Flash({ message, tone = "good", onClose }: { message: string; tone?: "good" | "bad" | "info"; onClose?: () => void }) {
  if (!message) return null;
  const cls = tone === "bad" ? "bg-bad-soft text-bad" : tone === "info" ? "bg-brand-soft text-brand" : "bg-good-soft text-good";
  return (
    <div className={`flex items-start justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${cls}`} role="status">
      <span>{message}</span>
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
          <XIcon size={16} />
        </button>
      ) : null}
    </div>
  );
}

export function useFlash(timeout = 4200) {
  const [flash, setFlash] = useState<{ message: string; tone: "good" | "bad" | "info" }>({ message: "", tone: "good" });
  useEffect(() => {
    if (!flash.message) return;
    const t = setTimeout(() => setFlash({ message: "", tone: "good" }), timeout);
    return () => clearTimeout(t);
  }, [flash, timeout]);
  return {
    flash,
    show: (message: string, tone: "good" | "bad" | "info" = "good") => setFlash({ message, tone }),
    clear: () => setFlash({ message: "", tone: "good" }),
    node: flash.message ? <Flash message={flash.message} tone={flash.tone} onClose={() => setFlash({ message: "", tone: "good" })} /> : null,
  };
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-xs text-ink3">{hint}</p> : null}
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "good" | "bad" | "warn" | "accent" }) {
  const cls =
    tone === "brand"
      ? "bg-brand-soft text-brand"
      : tone === "good"
        ? "bg-good-soft text-good"
        : tone === "bad"
          ? "bg-bad-soft text-bad"
          : tone === "warn"
            ? "bg-warn-soft text-warn"
            : tone === "accent"
              ? "bg-accent-soft text-accent-ink"
              : "bg-surface2 text-ink2";
  return <span className={`badge ${cls}`}>{children}</span>;
}

export function Disclosure({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="card-flat group p-4" open={defaultOpen}>
      <summary className="cursor-pointer list-none font-semibold marker:hidden">
        <span className="flex items-center justify-between gap-2">
          <span>{title}</span>
          <span className="text-ink3 transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="mt-3 text-sm text-ink2">{children}</div>
    </details>
  );
}
