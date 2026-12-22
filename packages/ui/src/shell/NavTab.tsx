import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

// The same pages as NavLink, as underlined tabs in the header row on small screens.
export function NavTab({
  to,
  exact = false,
  children,
}: {
  to: string;
  exact?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact, includeSearch: false }}
      className="text-fg-muted data-[status=active]:border-fg data-[status=active]:text-fg flex h-10 shrink-0 items-center border-b-2 border-transparent px-2.5 text-sm whitespace-nowrap transition-colors"
    >
      {children}
    </Link>
  );
}
