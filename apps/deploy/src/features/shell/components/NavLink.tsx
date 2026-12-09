import type { LinkProps } from "@tanstack/react-router";
import type { NavItem } from "~/features/shell/nav-items";
import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { PendingApprovalsCount } from "~/features/approvals/components/PendingApprovalsCount";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { spring } from "~/ui/motion-presets";

interface NavLinkProps {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
}

export function NavLink({ item, active, onNavigate }: NavLinkProps) {
  const t = useT();
  const Icon = item.icon;

  return (
    <Link
      to={item.to as LinkProps["to"]}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group rounded-control relative flex h-9 items-center gap-3 px-3 text-sm transition-colors",
        active ? "text-fg" : "text-fg-muted hover:bg-raised/50 hover:text-fg",
      )}
    >
      {active ? (
        <motion.span
          layoutId="sidebar-active"
          transition={spring.snappy}
          className="rounded-control border-line-strong bg-raised/70 absolute inset-0 border"
        >
          <span className="bg-ion absolute top-1/2 -left-px h-4 w-0.5 -translate-y-1/2 rounded-full shadow-[0_0_10px_var(--color-ion)]" />
        </motion.span>
      ) : null}
      <Icon
        className={cn(
          "relative size-4 shrink-0 transition-colors",
          active ? "text-ion" : "text-fg-subtle group-hover:text-fg-muted",
        )}
      />
      <span className="relative">{t(item.label)}</span>
      {item.badge === "pendingApprovals" ? <PendingApprovalsCount /> : null}
    </Link>
  );
}
