import type { LinkProps } from "@tanstack/react-router";
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { SidebarNav } from "~/features/shell/components/SidebarNav";
import { isNavItemActive, NAV_ITEMS } from "~/features/shell/nav-items";
import { cn } from "~/ui/class-names";

const PRIMARY_ITEMS = NAV_ITEMS.filter((item) => item.mobilePrimary);

const tabClasses =
  "flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[0.6875rem] transition-colors";

export function MobileNav() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const primaryActive = PRIMARY_ITEMS.some((item) =>
    isNavItemActive(item, pathname),
  );

  return (
    <>
      <nav
        aria-label={t("shell.mobileNav.primary")}
        className="glass fixed inset-x-0 bottom-0 z-40 flex border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item, pathname);
          return (
            <Link
              key={item.to}
              to={item.to as LinkProps["to"]}
              aria-current={active ? "page" : undefined}
              className={cn(tabClasses, active ? "text-ion" : "text-fg-subtle")}
            >
              <Icon className="size-5" />
              {t(item.label)}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            tabClasses,
            !primaryActive ? "text-ion" : "text-fg-subtle",
          )}
        >
          <Menu className="size-5" />
          {t("shell.mobileNav.more")}
        </button>
      </nav>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.08_0.03_262/0.6)] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
          <Dialog.Popup className="border-line-strong bg-surface-solid fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[20px] border border-b-0 px-3 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-ending-style:translate-y-full data-ending-style:duration-200 data-starting-style:translate-y-full lg:hidden">
            <div
              aria-hidden
              className="bg-line-strong mx-auto mb-3 h-1 w-10 rounded-full"
            />
            <Dialog.Title className="sr-only">
              {t("shell.mobileNav.navigation")}
            </Dialog.Title>
            <SidebarNav
              layoutId="sheet"
              withAccount
              onNavigate={() => setOpen(false)}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
