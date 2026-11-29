import type { ReactNode } from "react";
import type { NavPath } from "~/features/shell/nav-items";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

export function StatusCell({
  to,
  label,
  value,
  detail,
}: {
  to: NavPath;
  label: string;
  value: ReactNode;
  detail: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="group hover:bg-raised/40 flex min-w-0 flex-col gap-1 p-4 transition-colors sm:p-5"
    >
      <span className="text-fg-subtle flex items-center justify-between gap-2 text-sm">
        {label}
        <ChevronRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      <span className="font-display truncate text-lg font-medium tracking-tight">
        {value}
      </span>
      <span className="text-fg-muted text-sm">{detail}</span>
    </Link>
  );
}
