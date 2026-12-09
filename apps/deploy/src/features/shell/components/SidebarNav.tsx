import { useRouterState } from "@tanstack/react-router";
import { LayoutGroup } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { AdvancedNavGroup } from "~/features/shell/components/AdvancedNavGroup";
import { NavLink } from "~/features/shell/components/NavLink";
import { isNavItemActive, navItemsIn } from "~/features/shell/nav-items";

interface SidebarNavProps {
  // Used in the mobile sheet to close it after navigation.
  onNavigate?: () => void;
  layoutId: string;
  // The mobile sheet also lists the account pages, because it has no account menu.
  withAccount?: boolean;
}

export function SidebarNav({
  onNavigate,
  layoutId,
  withAccount = false,
}: SidebarNavProps) {
  const t = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <LayoutGroup id={layoutId}>
      <nav
        aria-label={t("shell.sidebarNav.main")}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-0.5">
          {navItemsIn("main").map((item) => (
            <NavLink
              key={item.to}
              item={item}
              active={isNavItemActive(item, pathname)}
              onNavigate={onNavigate}
            />
          ))}
        </div>
        <AdvancedNavGroup pathname={pathname} onNavigate={onNavigate} />
        {withAccount ? (
          <div className="flex flex-col gap-0.5">
            <div className="text-fg-subtle px-3 pb-1 text-xs">
              {t("shell.sidebarNav.account")}
            </div>
            {navItemsIn("account").map((item) => (
              <NavLink
                key={item.to}
                item={item}
                active={isNavItemActive(item, pathname)}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ) : null}
      </nav>
    </LayoutGroup>
  );
}
