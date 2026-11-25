import type { ReactNode } from "react";
import type { OverviewRow, totalsOf } from "~/features/stats/stats";
import type { ChartTone } from "~/ui/Sparkline";
import { Delta } from "~/ui/Delta";
import { formatCount } from "~/ui/format-number";
import { Link } from "~/ui/Link";
import { LiveDot } from "~/ui/LiveDot";
import { panel } from "~/ui/panel";
import { Sparkline } from "~/ui/Sparkline";

const grid =
  "md:grid md:grid-cols-[minmax(0,2fr)_5rem_6rem_6.5rem_minmax(0,1.6fr)] md:items-center md:gap-5";

const head = "text-fg-subtle text-xs";
const num = "font-mono text-sm tabular-nums md:text-right";

function toneOf(row: { mover: OverviewRow["mover"] }): ChartTone {
  if (row.mover === "up") return "rise";
  if (row.mover === "down") return "fall";
  return "accent";
}

export function OverviewTable({
  rows,
  totals,
  colorOf,
  linked = true,
}: {
  rows: OverviewRow[];
  totals: ReturnType<typeof totalsOf>;
  colorOf: (id: string) => string;
  linked?: boolean;
}) {
  return (
    <div className={`${panel} overflow-hidden`}>
      <div
        aria-hidden
        className={`${grid} border-line hidden border-b px-5 py-2.5 md:grid`}
      >
        <span className={head}>App</span>
        <span className={`${head} text-right`}>Today</span>
        <span className={`${head} text-right`}>7 days</span>
        <span className={`${head} text-right`}>Change</span>
        <span className={head}>Last 14 days</span>
      </div>
      <ul className="divide-line divide-y">
        {rows.map((row, index) => (
          <li
            key={row.id}
            className="animate-rise-in"
            style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
          >
            <AppRow row={row} color={colorOf(row.id)} linked={linked} />
          </li>
        ))}
      </ul>
      <div
        className={`${grid} border-line bg-raised/40 hidden border-t px-5 py-3 md:grid`}
      >
        <span className="text-sm font-medium">Total</span>
        <span className={num}>{formatCount(totals.today)}</span>
        <span className={num}>{formatCount(totals.current)}</span>
        <span className="text-right">
          <Delta change={totals.change} />
        </span>
        <Sparkline values={totals.daily} label="All apps, last 14 days" />
      </div>
    </div>
  );
}

function AppRow({
  row,
  color,
  linked,
}: {
  row: OverviewRow;
  color: string;
  linked: boolean;
}) {
  const quiet = row.current + row.previous === 0;
  const change = quiet ? (
    <span className="text-fg-subtle font-mono text-sm">—</span>
  ) : (
    <Delta change={row.change} strong={row.mover !== null} />
  );
  const moverLabel =
    row.mover === "up" ? "Big jump" : row.mover === "down" ? "Big drop" : "";
  return (
    <RowShell
      href={linked ? `/sites/${row.id}` : null}
      className={`${grid} flex flex-col gap-3 px-4 py-3.5 sm:px-5 ${linked ? "hover:bg-raised/50 transition-colors focus-visible:-outline-offset-2" : ""}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <LiveDot live={row.live > 0} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ background: color }}
            />
            <span className="truncate font-medium">{row.name}</span>
            {row.tag && (
              <span className="rounded-chip bg-raised text-2xs text-fg-subtle shrink-0 px-1.5 leading-5">
                {row.tag}
              </span>
            )}
          </div>
          <p className="text-fg-subtle truncate font-mono text-xs">
            {row.domain}
            {row.live > 0 && (
              <span className="text-rise"> · {row.live} online</span>
            )}
          </p>
        </div>
        <span className="ml-auto md:hidden">{change}</span>
      </div>

      <span className={`${num} hidden md:block`}>{formatCount(row.today)}</span>
      <span className={`${num} hidden md:block`}>
        {formatCount(row.current)}
      </span>
      <span
        className="hidden text-right md:block"
        title={moverLabel || undefined}
      >
        {change}
        {moverLabel && <span className="sr-only"> {moverLabel}</span>}
      </span>
      {quiet ? (
        <span className="text-fg-subtle text-xs">No visits yet</span>
      ) : (
        <Sparkline
          values={row.daily}
          tone={toneOf(row)}
          label={`${row.name}, visitors in the last 14 days`}
        />
      )}
      <span className="text-fg-muted flex gap-4 text-xs md:hidden">
        <span>
          Today{" "}
          <span className="text-fg font-mono">{formatCount(row.today)}</span>
        </span>
        <span>
          7 days{" "}
          <span className="text-fg font-mono">{formatCount(row.current)}</span>
        </span>
      </span>
    </RowShell>
  );
}

function RowShell({
  href,
  className,
  children,
}: {
  href: string | null;
  className: string;
  children: ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
