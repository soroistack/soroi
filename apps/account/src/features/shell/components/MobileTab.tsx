import type { NavPath } from "~/features/shell/nav-items";
import { Link } from "@tanstack/react-router";

export function MobileTab({ to, label }: { to: NavPath; label: string }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="text-fg-muted data-[status=active]:border-fg data-[status=active]:text-fg -mb-px flex h-10 shrink-0 items-center border-b-2 border-transparent px-2.5 text-sm whitespace-nowrap transition-colors"
    >
      {label}
    </Link>
  );
}
