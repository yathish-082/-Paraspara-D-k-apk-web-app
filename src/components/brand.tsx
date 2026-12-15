import Link from "next/link";

const cls = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" ");

/**
 * The app's brand mark: the Paraspara emblem plus the name.
 * Used in every header instead of the old generic sparkle icon.
 */
export function BrandMark({
  href = "/",
  size = 36,
  subtitle,
  name = "Paraspara Dīkṣā",
  className,
}: {
  href?: string;
  size?: number;
  subtitle?: string;
  name?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={cls("flex min-w-0 items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icon-paraspara-192.png"
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-xl"
      />
      <span className="min-w-0">
        <span className="block truncate font-display font-bold leading-tight" style={{ fontSize: Math.max(15, size * 0.44) }}>
          {name}
        </span>
        {subtitle ? <span className="block truncate text-[0.6875rem] font-semibold text-ink3">{subtitle}</span> : null}
      </span>
    </Link>
  );
}
