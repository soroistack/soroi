import type { Viewer } from "~/features/accounts/accounts";
import { useLocation } from "@tanstack/react-router";
import { AccountMenu } from "~/features/shell/components/AccountMenu";
import { Logo } from "~/features/shell/components/Logo";
import { buttonClasses } from "~/ui/button-classes";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

export function TopBar({ viewer }: { viewer: Viewer | null }) {
  const pathname = useLocation({ select: (l) => l.pathname });
  const onAuthPage = pathname === "/login" || pathname === "/signup";
  return (
    <header className="border-line bg-canvas/75 sticky top-0 z-40 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-8">
        <Link href="/" className="rounded-control flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-base font-medium tracking-tight">
            Glance
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {viewer ? (
            <>
              <Link
                href="/sites/new"
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="plus" className="size-3.5" />
                Add app
              </Link>
              <Link
                href="/settings"
                className="rounded-control border-line bg-raised/40 text-fg-muted hover:border-accent/40 hover:text-fg flex size-9 items-center justify-center border transition-colors"
                title="Settings"
                aria-label="Settings"
              >
                <Icon name="gear" className="size-4" />
              </Link>
              <AccountMenu viewer={viewer} />
            </>
          ) : (
            !onAuthPage && (
              <Link href="/login" className={buttonClasses("ghost", "sm")}>
                Log in
              </Link>
            )
          )}
        </div>
      </div>
    </header>
  );
}
