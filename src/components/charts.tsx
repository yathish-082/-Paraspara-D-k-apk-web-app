"use client";

/** Hand-rolled SVG charts. No chart dependency, no client-side layout thrash. */

export function Sparkline({
  data,
  height = 64,
  tone = "brand",
  label,
}: {
  data: number[];
  height?: number;
  tone?: "brand" | "good" | "bad";
  label?: string;
}) {
  const values = data.length ? data : [0, 0];
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const width = 320;
  const pad = 4;
  const x = (i: number) => pad + (i * (width - pad * 2)) / Math.max(1, values.length - 1);
  const y = (v: number) => height - pad - ((v - min) / Math.max(1, max - min)) * (height - pad * 2);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;
  const color = tone === "good" ? "rgb(var(--good))" : tone === "bad" ? "rgb(var(--bad))" : "rgb(var(--brand))";
  const gid = `spark-${tone}-${values.length}-${Math.round(max)}`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-16 w-full"
      preserveAspectRatio="none"
      role="img"
      aria-label={label ?? "Trend"}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Bars({
  data,
  height = 150,
  suffix = "",
  tone = "brand",
}: {
  data: { label: string; value: number; tone?: "brand" | "good" | "bad" | "warn" }[];
  height?: number;
  suffix?: string;
  tone?: "brand" | "good" | "bad" | "warn";
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="w-full" role="img" aria-label="Bar chart">
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((d, i) => {
          const h = Math.max(3, (d.value / max) * (height - 26));
          const cls =
            d.tone === "good"
              ? "bg-good"
              : d.tone === "bad"
                ? "bg-bad"
                : d.tone === "warn"
                  ? "bg-warn"
                  : tone === "good"
                    ? "bg-good"
                    : tone === "bad"
                      ? "bg-bad"
                      : tone === "warn"
                        ? "bg-warn"
                        : "bg-brand";
          return (
            <div key={i} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[0.625rem] font-bold tabular-nums text-ink3 opacity-0 transition group-hover:opacity-100">
                {Math.round(d.value)}
                {suffix}
              </span>
              <div className={`w-full max-w-[38px] rounded-t-md ${cls} opacity-85 transition group-hover:opacity-100`} style={{ height: h }} />
              <span className="max-w-full truncate text-[0.625rem] font-medium text-ink3">{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Heatmap({
  data,
  weeks = 14,
}: {
  data: { date: string; value: number }[];
  weeks?: number;
}) {
  const map = new Map(data.map((d) => [d.date, d.value]));
  const days: { date: string; value: number }[] = [];
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const offset = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - offset - (weeks - 1) * 7);
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, value: map.get(key) ?? 0 });
  }
  const cols: { date: string; value: number }[][] = [];
  for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7));
  return (
    <div className="scroll-x overflow-x-auto">
      <div className="flex gap-1" role="img" aria-label="Study activity heatmap">
        {cols.map((col, ci) => (
          <div key={ci} className="flex flex-col gap-1">
            {col.map((d) => (
              <div
                key={d.date}
                className={`heat-${Math.max(0, Math.min(5, d.value))} h-3.5 w-3.5 rounded-[4px]`}
                title={`${d.date}: ${d.value ? `${d.value} action${d.value > 1 ? "s" : ""}` : "no activity"}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-[0.6875rem] text-ink3">
        <span>Less</span>
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <span key={v} className={`heat-${v} h-2.5 w-2.5 rounded-[3px]`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

export function AccuracyBar({
  correct,
  wrong,
  skipped,
}: {
  correct: number;
  wrong: number;
  skipped: number;
}) {
  const total = Math.max(1, correct + wrong + skipped);
  const c = (correct / total) * 100;
  const w = (wrong / total) * 100;
  const s = (skipped / total) * 100;
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface2" role="img" aria-label={`${correct} correct, ${wrong} wrong, ${skipped} skipped`}>
        <div className="bg-good" style={{ width: `${c}%` }} />
        <div className="bg-bad" style={{ width: `${w}%` }} />
        <div className="bg-warn" style={{ width: `${s}%` }} />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 text-[0.6875rem] font-semibold text-ink3">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-good" /> {correct} correct</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-bad" /> {wrong} wrong</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-warn" /> {skipped} skipped</span>
      </div>
    </div>
  );
}

export function ScoreDial({ score, max }: { score: number; max: number }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, score / max)) : 0;
  const size = 132;
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = ratio >= 0.6 ? "rgb(var(--good))" : ratio >= 0.4 ? "rgb(var(--warn))" : "rgb(var(--bad))";
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`Score ${score} out of ${max}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--surface2))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${ratio * c} ${c}`}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-display text-2xl font-bold tabular-nums">{Math.round(score * 10) / 10}</div>
        <div className="text-[0.6875rem] font-semibold text-ink3">out of {Math.round(max)}</div>
      </div>
    </div>
  );
}
