"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, Disclosure, EmptyState, ErrorNote, Field, PageSkeleton, Pill, Sheet, Stat, useFlash } from "@/components/ui";
import { Bars } from "@/components/charts";
import {
  ArrowRight, CheckIcon, DownloadIcon, FlagIcon, InfoIcon, RefreshIcon, ShieldIcon, SparklesIcon, TargetIcon,
  TrashIcon, UploadIcon, WarningIcon, XIcon, EditIcon, ChartIcon, BookIcon,
} from "@/components/icons";
import { ApiError, fmtDate, fmtDateTime, post, useApi, cn } from "@/lib/client";

type Totals = {
  users: number; guests: number; pro: number; materials: number; cards: number; attempts: number;
  questions: number; pyq: number; needsReview: number; openReports: number; needsTranscript: number;
};

type ReviewRow = {
  id: string; exam_id: string; paper: string; pool: string; year: number | null; shift: string | null; qno: number | null;
  subject: string; topic: string; difficulty: string; stem: string; options: string[]; answer: string;
  explanation: string | null; source_url: string | null; source_ref: string | null; isPyq: boolean; published: boolean;
  created_at: string;
};

type ReportRow = {
  id: string; question_id: string | null; material_id: string | null; reason: string; detail: string | null;
  status: string; created_at: string; stem: string | null; answer: string | null; explanation: string | null;
  is_pyq: number | null; published: number | null; needs_review: number | null;
};

type AdminPayload = {
  owner: boolean;
  me: { id: string; role: string };
  people: Person[];
  totals: Totals;
  reviewQueue: ReviewRow[];
  reports: ReportRow[];
  flags: { key: string; value: string }[];
  imports: { exam_id: string; paper: string; year: number; n: number; published: number; review: number; last_at: string }[];
  catalogue: { id: string; name: string; short: string; papers: { id: string; name: string; size: number; durationMin: number; negative: number }[] }[];
  activity: { d: string; attempts: number; accuracy: number | null }[];
  payments: string;
  note: string;
};

type Person = {
  id: string; name: string; email: string | null; phone: string | null;
  role: "student" | "admin" | "owner"; plan: string; is_guest: boolean; created_at: string;
  attempts: number; materials: number; sessions: number;
};

export default function AdminPage() {
  return (
    <AppShell title="Admin">
      <Admin />
    </AppShell>
  );
}

function Admin() {
  const data = useApi<AdminPayload>("/api/admin");
  const flash = useFlash();
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<ReviewRow | null>(null);
  const [tab, setTab] = useState<"queue" | "import" | "reports" | "flags" | "people">("queue");

  if (data.loading) return <PageSkeleton />;
  if (data.error) {
    const denied = data.status === 403;
    return (
      <EmptyState
        icon={<ShieldIcon size={24} />}
        title={denied ? "Admin access only" : "The admin panel could not load"}
        body={
          denied
            ? "This area is for the review team. Sign in with the admin demo account to import official papers and clear reports."
            : data.error
        }
        action={denied ? { label: "Admin sign-in", href: "/signin" } : { label: "Try again", onClick: data.reload }}
        secondary={{ label: "Back home", href: "/home" }}
      />
    );
  }

  const d = data.data!;
  const t = d.totals;

  const call = async (key: string, body: Record<string, unknown>, success: string) => {
    setBusy(key);
    try {
      const res = await post<{ message?: string }>("/api/admin", body);
      flash.show(res.message ?? success);
      data.reload();
    } catch (err) {
      flash.show(err instanceof ApiError ? err.message : "That action failed.", "bad");
    } finally {
      setBusy(null);
    }
  };

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulk = async (action: "approve" | "reject" | "unpublish") => {
    const ids = [...selected];
    if (!ids.length) return;
    await call(action, { action, ids }, `${ids.length} question${ids.length === 1 ? "" : "s"} updated.`);
    setSelected(new Set());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">{d.owner ? "Control centre" : "Admin · content health"}</h1>
          <p className="mt-0.5 text-sm text-ink2">
            {d.owner
              ? "Total control: people, roles, question bank, reports and every feature flag."
              : "Import official papers, clear the review queue, resolve reports and flip controlled flags."}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-sm btn-outline" onClick={data.reload}>
            <RefreshIcon size={15} /> Refresh
          </button>
          <Link href="/home" className="btn-sm btn-ghost">Leave admin</Link>
        </div>
      </div>

      {flash.node ? <div>{flash.node}</div> : null}

      <div className="flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-brand">
        <InfoIcon size={17} className="mt-0.5 shrink-0" />
        <p>{d.note}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Students" value={t.users} hint={`${t.guests} guests`} icon={<TargetIcon size={16} />} />
        <Stat label="Pro" value={t.pro} hint="active plans" tone="brand" icon={<SparklesIcon size={16} />} />
        <Stat label="Practice Qs" value={t.questions} hint="authored" icon={<BookIcon size={16} />} />
        <Stat label="Official PYQs" value={t.pyq} hint={t.pyq ? "imported" : "none yet"} tone={t.pyq ? "good" : "warn"} icon={<ShieldIcon size={16} />} />
        <Stat label="Needs review" value={t.needsReview} hint="questions" tone={t.needsReview ? "warn" : "good"} icon={<WarningIcon size={16} />} />
        <Stat label="Open reports" value={t.openReports} hint="student flags" tone={t.openReports ? "bad" : "good"} icon={<FlagIcon size={16} />} />
      </div>

      <div className="tabbar">
        {([
          ["queue", `Review queue (${d.reviewQueue.length})`],
          ["import", "Import PYQ"],
          ["reports", `Reports (${d.reports.length})`],
          ["flags", "Flags & activity"],
          ...(d.owner ? [["people", `People (${d.people.length})`]] : []),
        ] as [typeof tab, string][]).map(([id, label]) => (
          <button key={id} type="button" className={cn("tab", tab === id && "tab-active")} onClick={() => setTab(id)} aria-selected={tab === id} role="tab">
            {label}
          </button>
        ))}
      </div>

      {tab === "people" && d.owner ? <PeoplePanel d={d} call={call} busy={busy} /> : null}

      {tab === "queue" ? (
        <div className="space-y-3">
          <Card className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold">Questions waiting for a human</h2>
              <p className="text-xs text-ink3">
                Imported PYQs without a key or explanation, and anything a student reported. Nothing here appears in a mock.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn-xs btn-outline" onClick={() => setSelected(new Set(d.reviewQueue.map((q) => q.id)))}>Select all</button>
              <button type="button" className="btn-xs btn-primary" disabled={!selected.size || busy !== null} onClick={() => bulk("approve")}>
                <CheckIcon size={13} /> Approve
              </button>
              <button type="button" className="btn-xs btn-outline" disabled={!selected.size || busy !== null} onClick={() => bulk("unpublish")}>Unpublish</button>
              <button type="button" className="btn-xs btn-ghost text-bad" disabled={!selected.size || busy !== null} onClick={() => bulk("reject")}>
                <TrashIcon size={13} /> Reject
              </button>
            </div>
          </Card>

          {!d.reviewQueue.length ? (
            <EmptyState
              icon={<CheckIcon size={24} />}
              title="The review queue is clear"
              body="No imported question is waiting for a key, an explanation or a human check. Import a paper, or a student report will land here."
              action={{ label: "Import an official paper", onClick: () => setTab("import") }}
              secondary={{ label: "Back home", href: "/home" }}
            />
          ) : (
            d.reviewQueue.map((q) => {
              const isSelected = selected.has(q.id);
              return (
                <Card key={q.id} className={cn("space-y-2.5", isSelected && "border-brand/60")}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold">
                      <input type="checkbox" className="h-4 w-4 accent-brand" checked={isSelected} onChange={() => toggle(q.id)} aria-label="Select question" />
                      Select
                    </label>
                    {q.isPyq ? <span className="badge-pyq">PYQ</span> : <span className="badge-practice">Practice</span>}
                    {q.published ? <Pill tone="good">Published</Pill> : <Pill tone="warn">Unpublished</Pill>}
                    {!q.answer ? <Pill tone="bad">No key</Pill> : null}
                    {!q.explanation ? <Pill tone="warn">No explanation</Pill> : null}
                    <span className="ml-auto text-[0.625rem] text-ink3">{fmtDateTime(q.created_at)}</span>
                  </div>

                  <p className="text-sm font-semibold leading-6">{q.stem}</p>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {q.options.map((opt, i) => (
                      <div key={i} className={cn("flex items-start gap-2 rounded-lg border px-2 py-1.5 text-xs", Number(q.answer) === i ? "border-good/50 bg-good-soft" : "border-line")}>
                        <span className="font-bold">{String.fromCharCode(65 + i)}</span>
                        <span className="leading-5">{opt}</span>
                        {Number(q.answer) === i ? <span className="ml-auto shrink-0 font-bold text-good">KEY</span> : null}
                      </div>
                    ))}
                  </div>
                  {q.explanation ? <p className="rounded-lg bg-surface2 px-2.5 py-2 text-xs leading-5 text-ink2">{q.explanation}</p> : <p className="text-xs text-warn">No explanation yet. Approving without one is allowed, but students will see “No explanation was written”.</p>}
                  <div className="flex flex-wrap items-center gap-2 text-[0.625rem] text-ink3">
                    <span>{q.exam_id} · {q.paper} · {q.year ?? "—"} · {q.subject} · {q.topic}</span>
                    {q.source_ref ? <span>· {q.source_ref}</span> : null}
                    {q.source_url ? <a href={q.source_url} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">source</a> : <span className="text-bad">· no source URL</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 border-t border-line pt-2">
                    <button type="button" className="btn-xs btn-primary" disabled={busy !== null} onClick={() => call("approve", { action: "approve", ids: [q.id] }, "Question approved and published.")}>
                      <CheckIcon size={12} /> Approve
                    </button>
                    <button type="button" className="btn-xs btn-outline" onClick={() => setEdit(q)}>
                      <EditIcon size={12} /> Fix key or text
                    </button>
                    <button type="button" className="btn-xs btn-ghost text-bad" disabled={busy !== null} onClick={() => call("reject", { action: "reject", ids: [q.id] }, "Question rejected and hidden.")}>
                      Reject
                    </button>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {tab === "import" ? <ImportPanel d={d} onImported={() => { data.reload(); setTab("queue"); }} /> : null}

      {tab === "reports" ? (
        <div className="space-y-3">
          <Card>
            <h2 className="font-display text-base font-bold">Student reports</h2>
            <p className="text-xs text-ink3">
              Every question has a report entry point. “Fixed” unpublishes the question and sends it back to the review
              queue; “Dismiss” closes the report without touching content.
            </p>
          </Card>
          {!d.reports.length ? (
            <EmptyState
              icon={<FlagIcon size={24} />}
              title="No open reports"
              body="Nothing is flagged right now. Reports appear here the moment a student taps Report."
              action={{ label: "Back to the queue", onClick: () => setTab("queue") }}
            />
          ) : (
            d.reports.map((r) => (
              <Card key={r.id} className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone="bad">{r.reason}</Pill>
                  {r.question_id ? <Pill tone="neutral">Question</Pill> : r.material_id ? <Pill tone="neutral">Material</Pill> : <Pill tone="warn">Unknown target</Pill>}
                  <span className="ml-auto text-[0.625rem] text-ink3">{fmtDateTime(r.created_at)}</span>
                </div>
                {r.stem ? <p className="text-sm font-semibold leading-6">{r.stem}</p> : <p className="text-sm text-ink3">The linked item no longer exists.</p>}
                {r.detail ? <p className="rounded-lg bg-surface2 px-2.5 py-2 text-xs leading-5 text-ink2">{r.detail}</p> : null}
                {r.explanation ? <p className="text-[0.6875rem] leading-5 text-ink3"><b className="text-ink2">Current explanation:</b> {r.explanation}</p> : null}
                <div className="flex flex-wrap gap-1.5 border-t border-line pt-2">
                  <button type="button" className="btn-xs btn-primary" disabled={busy !== null} onClick={() => call("resolve-fixed", { action: "resolve-report", id: r.id, resolution: "fixed" }, "Report resolved. The question is back in review.")}>
                    <CheckIcon size={12} /> Fixed — re-review
                  </button>
                  <button type="button" className="btn-xs btn-outline" disabled={busy !== null} onClick={() => call("resolve-dismissed", { action: "resolve-report", id: r.id, resolution: "dismissed" }, "Report dismissed. Content unchanged.")}>
                    Dismiss
                  </button>
                  {r.question_id ? (
                    <button
                      type="button"
                      className="btn-xs btn-ghost"
                      onClick={() => {
                        const q = d.reviewQueue.find((x) => x.id === r.question_id);
                        if (q) setEdit(q);
                        else flash.show("That question is published, not in the queue. Unpublish it first.", "info");
                      }}
                    >
                      Open in queue
                    </button>
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {tab === "flags" ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <h2 className="mb-1 font-display text-base font-bold">Controlled flags</h2>
            <p className="mb-3 text-xs text-ink3">Changing a flag takes effect immediately. Both keys below are intentionally conservative by default.</p>
            <div className="space-y-2">
              {d.flags.map((f) => (
                <FlagRow key={f.key} flag={f} onSave={(value) => call(`flag-${f.key}`, { action: "set-flag", key: f.key, value }, `${f.key} set to ${value}.`)} busy={busy !== null} />
              ))}
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold"><ChartIcon size={16} /> Last 7 days</h2>
              {d.activity.length ? (
                <>
                  <Bars data={d.activity.map((a) => ({ label: fmtDate(a.d, { day: "numeric" }), value: a.attempts }))} height={120} />
                  <p className="mt-2 text-xs text-ink3">{d.activity.reduce((s, a) => s + a.attempts, 0)} submitted attempts.</p>
                </>
              ) : (
                <p className="text-sm text-ink2">No attempts in the last week.</p>
              )}
            </Card>

            <Card>
              <h2 className="mb-2 font-display text-base font-bold">Imports</h2>
              {d.imports.length ? (
                <div className="space-y-1.5">
                  {d.imports.map((im) => (
                    <div key={`${im.exam_id}-${im.paper}-${im.year}`} className="rounded-lg border border-line px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-xs font-semibold">{im.exam_id} · {im.paper} · {im.year}</p>
                        <span className="shrink-0 text-[0.625rem] text-ink3">{im.n} Qs</span>
                      </div>
                      <p className="text-[0.625rem] text-ink3">{im.published} published · {im.review} in review · last {fmtDate(im.last_at)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-line p-3 text-center">
                  <p className="text-sm font-semibold">No official paper imported</p>
                  <p className="mt-0.5 text-xs text-ink3">Practice questions stay labelled Practice until a real paper with a source URL is added.</p>
                  <button type="button" className="btn-xs btn-primary mt-2" onClick={() => setTab("import")}>Import a paper</button>
                </div>
              )}
            </Card>

            <div className="rounded-2xl border border-line bg-surface2 p-3.5 text-xs leading-5 text-ink3">
              <p><b className="text-ink2">Payment mode:</b> {d.payments}. {d.payments === "sandbox" ? "No money moves. Never present sandbox purchases as real revenue." : "Live gateway is on — verify webhook signatures before activation."}</p>
            </div>
          </div>
        </div>
      ) : null}

      <QuestionEditSheet
        question={edit}
        onClose={() => setEdit(null)}
        onSave={async (body) => {
          await call("save", { action: "save-question", ...body }, "Question saved and cleared from review.");
          setEdit(null);
        }}
        busy={busy === "save"}
      />
    </div>
  );
}

/* ------------------------- owner: people & access ------------------------- */

function PeoplePanel({
  d,
  call,
  busy,
}: {
  d: AdminPayload;
  call: (key: string, body: Record<string, unknown>, success: string) => Promise<void>;
  busy: string | null;
}) {
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ mode: "edit" | "create" | "password"; person?: Person } | null>(null);

  const people = d.people.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.email ?? "", p.role, p.plan].some((v) => v.toLowerCase().includes(q));
  });

  const owners = d.people.filter((p) => p.role === "owner").length;

  const remove = (p: Person) => {
    if (!window.confirm(`Delete ${p.name}? Their sessions, attempts, notes and cards are removed with the account.`)) return;
    void call("person-delete", { action: "delete-user", id: p.id }, `${p.name} deleted.`);
  };

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold">People & access</h2>
          <p className="text-xs text-ink3">
            Every account on this server. You can edit anyone, add accounts, change roles, reset passwords and delete.
            {" "}{owners} owner{owners === 1 ? "" : "s"}.
          </p>
        </div>
        <button type="button" className="btn-sm btn-primary" onClick={() => setSheet({ mode: "create" })}>
          + Add account
        </button>
      </Card>

      <input
        className="input"
        placeholder="Search by name, email, role or plan…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search people"
      />

      {!people.length ? (
        <EmptyState
          icon={<ShieldIcon size={24} />}
          title="No account matches"
          body="Clear the search to see everyone, or add a new account."
          action={{ label: "Clear search", onClick: () => setQuery("") }}
        />
      ) : (
        people.map((p) => (
          <Card key={p.id} className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-xs font-bold text-brand">
                {initials(p.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {p.name} {p.id === d.me.id ? <span className="text-[0.625rem] font-normal text-ink3">(you)</span> : null}
                </p>
                <p className="truncate text-xs text-ink3">{p.email ?? (p.phone ? `+91 ${p.phone}` : "No email or phone")}</p>
              </div>
              {p.role === "owner" ? <Pill tone="accent">Owner</Pill> : p.role === "admin" ? <Pill tone="brand">Admin</Pill> : <Pill tone="neutral">Student</Pill>}
              <Pill tone={p.plan === "pro" ? "good" : "neutral"}>{p.plan}</Pill>
              {p.is_guest ? <Pill tone="warn">Guest</Pill> : null}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[0.625rem] text-ink3">
              <span>{p.attempts} attempts</span>
              <span>{p.materials} materials</span>
              <span>{p.sessions} active sessions</span>
              <span>joined {fmtDate(p.created_at)}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 border-t border-line pt-2">
              <button type="button" className="btn-xs btn-outline" onClick={() => setSheet({ mode: "edit", person: p })}>
                <EditIcon size={12} /> Edit
              </button>
              <button type="button" className="btn-xs btn-outline" onClick={() => setSheet({ mode: "password", person: p })}>
                <ShieldIcon size={12} /> Password
              </button>
              <button
                type="button"
                className="btn-xs btn-ghost text-bad disabled:opacity-40"
                disabled={p.role === "owner" || p.id === d.me.id || busy !== null}
                onClick={() => remove(p)}
                title={p.role === "owner" ? "Change the role before deleting an owner" : undefined}
              >
                <TrashIcon size={12} /> Delete
              </button>
            </div>
          </Card>
        ))
      )}

      <PersonSheet
        sheet={sheet}
        onClose={() => setSheet(null)}
        onSave={async (body, success) => {
          await call(`person-${String(body.action)}`, body, success);
          setSheet(null);
        }}
        busy={busy !== null}
      />
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

function PersonSheet({
  sheet,
  onClose,
  onSave,
  busy,
}: {
  sheet: { mode: "edit" | "create" | "password"; person?: Person } | null;
  onClose: () => void;
  onSave: (body: Record<string, unknown>, success: string) => Promise<void>;
  busy: boolean;
}) {
  const person = sheet?.person;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState("free");
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!sheet) return;
    setName(person?.name ?? "");
    setEmail(person?.email ?? "");
    setPlan(person?.plan ?? "free");
    setRole(person?.role ?? "student");
    setPassword("");
    setError("");
  }, [sheet, person]);

  const mode = sheet?.mode ?? "edit";
  const title = mode === "create" ? "Add an account" : mode === "password" ? `Password · ${person?.name ?? ""}` : `Edit · ${person?.name ?? ""}`;

  const submit = async () => {
    setError("");
    if (mode === "password") {
      if (password.length < 8) { setError("Use at least 8 characters."); return; }
      await onSave({ action: "reset-password", id: person?.id, password }, "Password changed.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Enter a valid email address."); return; }
    if (mode === "create" && password.length < 8) { setError("Use at least 8 characters for the password."); return; }
    if (mode === "create") {
      await onSave({ action: "create-user", name: name.trim(), email: email.trim(), password, role }, "Account created.");
    } else {
      await onSave({ action: "save-user", id: person?.id, name: name.trim(), email: email.trim(), plan, role }, "Account updated.");
    }
  };

  return (
    <Sheet
      open={Boolean(sheet)}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" disabled={busy} onClick={submit}>
            {busy ? "Saving…" : mode === "create" ? "Create account" : mode === "password" ? "Change password" : "Save changes"}
          </button>
        </>
      }
    >
      {error ? <ErrorNote message={error} /> : null}
      {mode === "password" ? (
        <>
          <p className="text-sm text-ink2">
            Set a new password for <b>{person?.name}</b>. Every session they have open is signed out immediately.
          </p>
          <Field label="New password" hint="At least 8 characters." htmlFor="person-password">
            <input id="person-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
        </>
      ) : (
        <>
          <Field label="Name" htmlFor="person-name">
            <input id="person-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="person-email">
            <input id="person-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Field>
          {mode === "create" ? (
            <Field label="Password" hint="At least 8 characters." htmlFor="person-new-password">
              <input id="person-new-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role" hint="Owner has total control." htmlFor="person-role">
              <select id="person-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="student">Student</option>
                <option value="admin">Admin (content)</option>
                <option value="owner">Owner (everything)</option>
              </select>
            </Field>
            {mode === "edit" ? (
              <Field label="Plan" htmlFor="person-plan">
                <select id="person-plan" className="input" value={plan} onChange={(e) => setPlan(e.target.value)}>
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                </select>
              </Field>
            ) : null}
          </div>
          {mode === "edit" && person?.role === "owner" && role !== "owner" ? (
            <p className="rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
              This account is an owner. Removing the last owner is refused by the server.
            </p>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

function FlagRow({ flag, onSave, busy }: { flag: { key: string; value: string }; onSave: (value: string) => void; busy: boolean }) {
  const [value, setValue] = useState(flag.value);
  useEffect(() => setValue(flag.value), [flag.value]);
  const hint =
    flag.key === "payments"
      ? "sandbox = simulated UPI/card, no money. live = real gateway (needs Razorpay keys and webhook verification)."
      : flag.key === "pyq_auto_approve"
        ? "on = imports publish immediately when they have a key and explanation. off = everything waits for a human."
        : "A controlled switch read by the server.";
  return (
    <div className="rounded-xl border border-line p-2.5">
      <p className="text-sm font-semibold">{flag.key}</p>
      <p className="mt-0.5 text-[0.6875rem] leading-5 text-ink3">{hint}</p>
      <div className="mt-1.5 flex gap-1.5">
        <input className="input h-9 min-h-0 flex-1 text-sm" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${flag.key} value`} />
        <button type="button" className="btn-xs btn-outline shrink-0" disabled={busy || !value.trim()} onClick={() => onSave(value.trim())}>
          Save
        </button>
      </div>
    </div>
  );
}

function ImportPanel({ d, onImported }: { d: AdminPayload; onImported: () => void }) {
  const flash = useFlash();
  const [examId, setExamId] = useState(d.catalogue[0]?.id ?? "");
  const [paperId, setPaperId] = useState(d.catalogue[0]?.papers[0]?.id ?? "");
  const [year, setYear] = useState(String(new Date().getFullYear() - 1));
  const [shift, setShift] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [payload, setPayload] = useState("");
  const [allowAll, setAllowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const exam = useMemo(() => d.catalogue.find((e) => e.id === examId) ?? null, [d.catalogue, examId]);

  useEffect(() => {
    if (exam && !exam.papers.some((p) => p.id === paperId)) setPaperId(exam.papers[0]?.id ?? "");
  }, [exam, paperId]);

  const submit = async () => {
    setError("");
    let questions: unknown;
    try {
      questions = JSON.parse(payload);
    } catch {
      setError("That is not valid JSON. Paste an array like [{\"stem\": \"…\", \"options\": [\"…\"], \"answer\": 0}].");
      return;
    }
    if (!Array.isArray(questions) || !questions.length) {
      setError("The JSON must be a non-empty array of questions.");
      return;
    }
    setBusy(true);
    try {
      const res = await post<{ message: string }>("/api/admin", {
        action: "import",
        examId,
        paperId,
        year: Number(year),
        shift: shift || null,
        sourceUrl,
        allowAllOfTheAbove: allowAll,
        questions,
      });
      flash.show(res.message);
      setPayload("");
      onImported();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Import failed. Check the fields and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
      <Card className="space-y-3">
        {error ? <ErrorNote message={error} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Exam" htmlFor="imp-exam">
            <select id="imp-exam" className="input" value={examId} onChange={(e) => setExamId(e.target.value)}>
              {d.catalogue.map((e) => <option key={e.id} value={e.id}>{e.short} — {e.name}</option>)}
            </select>
          </Field>
          <Field label="Paper" htmlFor="imp-paper">
            <select id="imp-paper" className="input" value={paperId} onChange={(e) => setPaperId(e.target.value)}>
              {(exam?.papers ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Paper year" hint="The actual year of the paper. Not the year you are preparing for." htmlFor="imp-year">
            <input id="imp-year" className="input" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} />
          </Field>
          <Field label="Shift (optional)" htmlFor="imp-shift">
            <input id="imp-shift" className="input" value={shift} onChange={(e) => setShift(e.target.value)} placeholder="Shift 1 / 21 Jan, morning" />
          </Field>
        </div>
        <Field label="Official source URL" hint="Required. A PYQ without an official source cannot be published." htmlFor="imp-url">
          <input id="imp-url" type="url" className="input" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://upsc.gov.in/…" />
        </Field>
        <Field label="Questions (JSON array)" hint="Each: {stem, options, answer (index or letter), explanation, subject, topic, difficulty}." htmlFor="imp-json">
          <textarea
            id="imp-json"
            className="input min-h-[220px] resize-y font-mono text-xs leading-5"
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            placeholder={'[\n  {\n    "stem": "The question exactly as printed…",\n    "options": ["First option", "Second option", "Third option", "Fourth option"],\n    "answer": 2,\n    "explanation": "Why that option is correct, in your own words.",\n    "subject": "Polity & Governance",\n    "topic": "Fundamental Rights",\n    "difficulty": "medium"\n  }\n]'}
          />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-brand" checked={allowAll} onChange={(e) => setAllowAll(e.target.checked)} />
          <span>Allow “all/none of the above” options <span className="text-ink3">(only if the paper actually printed them)</span></span>
        </label>
        <button type="button" className="btn-primary w-full" disabled={busy || !payload.trim() || !sourceUrl.trim()} onClick={submit}>
          <UploadIcon size={16} /> {busy ? "Importing…" : "Import into the review queue"}
        </button>
      </Card>

      <div className="space-y-4">
        <Card>
          <h2 className="mb-1 font-display text-base font-bold">Honesty rules enforced by the server</h2>
          <ul className="space-y-2 text-sm text-ink2">
            {[
              "An official source URL is mandatory.",
              "A missing or ambiguous key sends the question to review.",
              "A missing explanation sends the question to review.",
              "Duplicates for the same paper and year are skipped.",
              "Approving a PYQ without a source URL is refused.",
              "Invented questions must never be imported here as PYQ.",
            ].map((r) => (
              <li key={r} className="flex items-start gap-2"><CheckIcon size={14} className="mt-0.5 shrink-0 text-good" /> {r}</li>
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-1 font-display text-base font-bold">Before you paste</h2>
          <p className="text-xs leading-5 text-ink3">
            Type the question text exactly as printed. Original explanations are fine and preferred — never copy a coaching
            answer key. If the official key is disputed or missing, leave <code>answer</code> out and let the review queue
            catch it.
          </p>
          <div className="mt-2 rounded-lg bg-warn-soft px-2.5 py-2 text-[0.6875rem] leading-5 text-warn">
            <WarningIcon size={12} className="mr-1 inline" />
            Do not use this importer to make practice sets look like PYQs. That is the one thing the product refuses to fake.
          </div>
        </Card>

        <Card>
          <h2 className="mb-2 font-display text-base font-bold">Pattern reference</h2>
          {exam ? (
            <div className="space-y-1.5 text-xs">
              {exam.papers.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-ink2">{p.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{p.size} Q · {p.durationMin}m · −{p.negative}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink2">Select an exam.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function QuestionEditSheet({
  question,
  onClose,
  onSave,
  busy,
}: {
  question: ReviewRow | null;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}) {
  const [stem, setStem] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [answer, setAnswer] = useState("0");
  const [explanation, setExplanation] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!question) return;
    setStem(question.stem);
    setOptions(question.options.length ? question.options : ["", "", "", ""]);
    setAnswer(question.answer || "0");
    setExplanation(question.explanation ?? "");
    setSubject(question.subject);
    setTopic(question.topic);
    setSourceUrl(question.source_url ?? "");
    setError("");
  }, [question]);

  return (
    <Sheet
      open={Boolean(question)}
      onClose={onClose}
      title="Fix the question"
      wide
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={async () => {
              setError("");
              if (stem.trim().length < 10) { setError("The question text is too short."); return; }
              if (options.some((o) => !o.trim())) { setError("Every option must have text. Remove extras with the × button."); return; }
              if (!options[Number(answer)]) { setError("The key must point at one of the options."); return; }
              if (question?.isPyq && !/^https?:\/\//.test(sourceUrl)) { setError("A PYQ needs its official source URL."); return; }
              try {
                await onSave({
                  id: question?.id,
                  stem: stem.trim(),
                  options: options.map((o) => o.trim()),
                  answer,
                  explanation: explanation.trim(),
                  subject: subject.trim() || "General Studies",
                  topic: topic.trim() || "Unclassified",
                  sourceUrl: sourceUrl.trim(),
                });
              } catch {
                setError("Could not save. Check the fields.");
              }
            }}
          >
            {busy ? "Saving…" : "Save & clear from review"}
          </button>
        </>
      }
    >
      {error ? <ErrorNote message={error} /> : null}
      <Field label="Question text" htmlFor="qe-stem">
        <textarea id="qe-stem" className="input min-h-[100px]" value={stem} onChange={(e) => setStem(e.target.value)} />
      </Field>
      <div>
        <span className="label">Options</span>
        <div className="space-y-1.5">
          {options.map((opt, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface2 text-xs font-bold">{String.fromCharCode(65 + i)}</span>
              <input className="input h-9 min-h-0 flex-1 text-sm" value={opt} onChange={(e) => setOptions((o) => o.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Option ${String.fromCharCode(65 + i)}`} />
              {options.length > 2 ? (
                <button type="button" className="rounded-lg p-1.5 text-ink3 hover:bg-surface2 hover:text-bad" aria-label={`Remove option ${String.fromCharCode(65 + i)}`} onClick={() => {
                  setOptions((o) => o.filter((_, j) => j !== i));
                  setAnswer((a) => (Number(a) >= options.length - 1 ? "0" : Number(a) > i ? String(Number(a) - 1) : a));
                }}>
                  <XIcon size={15} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {options.length < 6 ? (
          <button type="button" className="btn-xs btn-ghost mt-1.5" onClick={() => setOptions((o) => [...o, ""])}>+ Add option</button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Correct option" htmlFor="qe-answer">
          <select id="qe-answer" className="input" value={answer} onChange={(e) => setAnswer(e.target.value)}>
            {options.map((opt, i) => (
              <option key={i} value={i}>{String.fromCharCode(65 + i)}{opt ? ` — ${opt.slice(0, 40)}` : ""}</option>
            ))}
          </select>
        </Field>
        <Field label="Subject" htmlFor="qe-subject">
          <input id="qe-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Topic" htmlFor="qe-topic">
          <input id="qe-topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)} />
        </Field>
        <Field label="Source URL" hint={question?.isPyq ? "Required for a PYQ." : "Optional for practice questions."} htmlFor="qe-source">
          <input id="qe-source" className="input" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" />
        </Field>
      </div>
      <Field label="Explanation (in your own words)" hint="Leave blank only if you want the question to stay in review." htmlFor="qe-expl">
        <textarea id="qe-expl" className="input min-h-[100px]" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </Field>
      <p className="rounded-lg bg-surface2 px-2.5 py-2 text-[0.6875rem] leading-5 text-ink3">
        Saving clears the review flag but does not publish. Use Approve afterwards to put it back in front of students.
      </p>
    </Sheet>
  );
}
