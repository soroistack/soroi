import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AdminLink } from "../provider/AdminLink";
import { useIsActive } from "../provider/use-is-active";
import { cn } from "../theme/class-names";

interface NavItemProps {
  href: string;
  icon?: LucideIcon;
  // Text at the right, e.g. 12 or "3 unpaid".
  count?: ReactNode;
  // "accent" makes the count stand out, for things that need action.
  countTone?: "default" | "accent";
  // Overrides the provider's isActive check.
  active?: boolean;
  children: ReactNode;
}

export function NavItem({
  href,
  icon: Icon,
  count,
  countTone = "default",
  active,
  children,
}: NavItemProps) {
  const isActive = useIsActive(href, active);

  return (
    <AdminLink
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "rounded-control group flex h-9 shrink-0 items-center gap-3 px-2.5 text-sm transition-colors",
        isActive
          ? "bg-sidebar-active text-sidebar-fg"
          : "text-sidebar-fg/85 hover:bg-sidebar-active/60 hover:text-sidebar-fg",
      )}
    >
      {Icon ? (
        <Icon
          className={cn(
            "size-4 shrink-0",
            isActive ? "text-accent" : "text-sidebar-muted",
          )}
        />
      ) : null}
      <span className="flex-1 truncate">{children}</span>
      {count !== undefined ? (
        <span
          className={cn(
            "text-xs tabular-nums",
            countTone === "accent" ? "text-accent" : "text-sidebar-muted",
          )}
        >
          {count}
        </span>
      ) : null}
    </AdminLink>
  );
}
