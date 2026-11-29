import type { LucideIcon } from "lucide-react";
import type { NavPath } from "~/features/shell/nav-items";
import { Link } from "@tanstack/react-router";

export function NavItem({
  to,
  label,
  icon: Icon,
}: {
  to: NavPath;
  label: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="group rounded-control text-fg-muted hover:bg-raised/50 hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex h-9 items-center gap-3 px-3 text-sm transition-colors"
    >
      <Icon className="text-fg-subtle group-hover:text-fg-muted group-data-[status=active]:text-fg size-4 shrink-0 transition-colors" />
      {label}
    </Link>
  );
}
