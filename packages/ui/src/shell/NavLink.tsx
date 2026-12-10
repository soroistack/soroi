import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

// A top-level page in the header. `count` shows a badge, for example open items.
export function NavLink({
  to,
  exact = false,
  count = 0,
  children,
}: {
  to: string;
  exact?: boolean;
  count?: number;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact, includeSearch: false }}
      className="rounded-control text-fg-muted hover:text-fg data-[status=active]:bg-raised/70 data-[status=active]:text-fg flex items-center gap-1.5 px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
    >
      {children}
      {count > 0 ? (
        <span className="bg-plasma/15 text-plasma text-2xs rounded-chip px-1.5 font-mono font-medium">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
