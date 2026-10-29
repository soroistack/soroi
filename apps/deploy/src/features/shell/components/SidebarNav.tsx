import type { NavItem } from "~/features/shell/nav-items";
import { useRouterState } from "@tanstack/react-router";
import { LayoutGroup } from "motion/react";
import { NavLink } from "~/features/shell/components/NavLink";
import {
  isNavItemActive,
  NAV_GROUP_LABELS,
  NAV_ITEMS,
} from "~/features/shell/nav-items";

const GROUP_ORDER: NavItem["group"][] = [
  "main",
  "compute",
  "storage",
  "network",
  "account",
];

interface SidebarNavProps {
  // Used in the mobile sheet to close it after navigation.
  onNavigate?: () => void;
  layoutId: string;
}

export function SidebarNav({ onNavigate, layoutId }: SidebarNavProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <LayoutGroup id={layoutId}>
      <nav aria-label="Main" className="flex flex-col gap-5">
        {GROUP_ORDER.map((group) => {
          const label = NAV_GROUP_LABELS[group];
          return (
            <div key={group} className="flex flex-col gap-0.5">
              {label ? (
                <div className="text-fg-subtle px-3 pb-1 text-xs">{label}</div>
              ) : null}
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => (
                <NavLink
                  key={item.to}
                  item={item}
                  active={isNavItemActive(item, pathname)}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          );
        })}
      </nav>
    </LayoutGroup>
  );
}
