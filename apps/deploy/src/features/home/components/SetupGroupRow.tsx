import type { LinkProps } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ResourceStatus } from "~/ui/resource-status";
import { Link } from "@tanstack/react-router";
import { formatCents } from "~/features/billing/format-money";
import { StatusDot } from "~/ui/StatusDot";

const SHOWN_ITEMS = 4;

export interface SetupItem {
  id: string;
  name: string;
  detail: string;
  status: ResourceStatus;
  statusLabel?: string;
  monthlyCents: number | null;
  link: LinkProps;
}

interface SetupGroupRowProps {
  icon: LucideIcon;
  label: string;
  // The group's own page, e.g. /servers.
  link: LinkProps;
  items: SetupItem[];
  monthlyCents: number;
  free?: boolean;
}

// One kind of thing in "Your setup": a few items with their status and price, and the group total.
export function SetupGroupRow({
  icon: Icon,
  label,
  link,
  items,
  monthlyCents,
  free = false,
}: SetupGroupRowProps) {
  const hidden = items.length - SHOWN_ITEMS;
  return (
    <div className="border-line grid gap-3 border-t py-4 first:border-t-0 sm:grid-cols-[11rem_minmax(0,1fr)_6rem] sm:items-start">
      <Link
        {...link}
        className="text-fg hover:text-ion flex items-center gap-2.5 text-sm font-medium transition-colors"
      >
        <Icon className="text-fg-subtle size-4" />
        {label}
        <span className="text-fg-subtle font-mono text-xs tabular-nums">
          {items.length}
        </span>
      </Link>
      {items.length === 0 ? (
        <p className="text-fg-subtle text-sm">None yet</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.slice(0, SHOWN_ITEMS).map((item) => (
            <li key={item.id}>
              <Link
                {...item.link}
                className="hover:bg-raised/60 rounded-control -mx-2 flex items-center gap-3 px-2 py-1.5 text-sm transition-colors"
              >
                <StatusDot
                  status={item.status}
                  label={item.statusLabel}
                  showLabel={false}
                />
                <span className="text-fg truncate font-mono">{item.name}</span>
                <span className="text-fg-subtle hidden truncate text-[0.8125rem] md:inline">
                  {item.detail}
                </span>
                <span className="text-fg-muted ml-auto shrink-0 font-mono text-xs tabular-nums">
                  {free || item.monthlyCents === 0
                    ? "Free"
                    : item.monthlyCents === null
                      ? "—"
                      : formatCents(item.monthlyCents)}
                </span>
              </Link>
            </li>
          ))}
          {hidden > 0 ? (
            <li>
              <Link
                {...link}
                className="text-fg-muted hover:text-fg text-[0.8125rem] underline-offset-4 hover:underline"
              >
                {hidden} more
              </Link>
            </li>
          ) : null}
        </ul>
      )}
      <span className="text-fg font-mono text-sm tabular-nums sm:text-right">
        {free ? "Free" : `${formatCents(monthlyCents)}/mo`}
      </span>
    </div>
  );
}
