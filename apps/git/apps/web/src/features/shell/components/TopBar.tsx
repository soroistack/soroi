import type { SuiteAppId } from "@soroi/suite/urls";
import type { Viewer } from "~/features/accounts/accounts";
import { AppsMenu } from "@soroi/ui";
import { useLocation } from "@tanstack/react-router";
import { useSuite } from "~/features/accounts/use-suite";
import { useOpenPalette } from "~/features/palette/use-open-palette";
import { AccountMenu } from "~/features/shell/components/AccountMenu";
import { Logo } from "~/features/shell/components/Logo";
import { WorkspaceSwitcher } from "~/features/workspaces/components/WorkspaceSwitcher";
import { useCurrentWorkspace } from "~/features/workspaces/use-current-workspace";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { buttonClasses } from "~/ui/button-classes";
import { Icon } from "~/ui/Icon";
import { Kbd } from "~/ui/Kbd";
import { Link } from "~/ui/Link";

const navItem =
  "flex h-9 items-center rounded-control border px-3 text-sm transition-colors";

export function TopBar({
  viewer,
  instanceName,
  pinnedApps,
  onLoginPage,
}: {
  viewer: Viewer | null;
  instanceName: string;
  pinnedApps: SuiteAppId[];
  onLoginPage: boolean;
}) {
  const pathname = useLocation({ select: (l) => l.pathname });
  // Repositories opens the current workspace, so it follows the switcher.
  const workspace = useCurrentWorkspace();
  const openPalette = useOpenPalette();
  const suite = useSuite();
  const reposActive = pathname === "/" || pathname === `/${workspace}`;
  return (
    <header className="border-line bg-canvas/75 sticky top-0 z-40 border-b backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-8">
        <Link
          href="/"
          className="rounded-control flex shrink-0 items-center gap-2.5"
        >
          <Logo />
          <span
            className={`font-display text-base font-medium tracking-tight ${viewer ? "hidden lg:inline" : "hidden sm:inline"}`}
          >
            {instanceName}
          </span>
        </Link>
        {viewer && (
          <>
            <span className="text-line-strong select-none">/</span>
            <WorkspaceSwitcher />
            <nav className="ml-2 hidden items-center gap-1 md:flex">
              <Link
                href={`/${workspace}`}
                aria-current={reposActive ? "page" : undefined}
                className={`${navItem} ${reposActive ? "border-line-strong bg-raised/70 text-fg" : "text-fg-muted hover:bg-raised/50 hover:text-fg border-transparent"}`}
              >
                Repositories
              </Link>
            </nav>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => openPalette("commands")}
            aria-label="Search or jump to"
            className="rounded-control border-line bg-raised/40 text-fg-subtle hover:border-accent/40 hover:bg-raised/70 hover:text-fg-muted flex size-9 cursor-pointer items-center justify-center gap-2.5 border text-sm transition-colors sm:w-64 sm:justify-start sm:pr-1.5 sm:pl-3"
          >
            <Icon name="search" className="size-4" />
            <span className="hidden flex-1 text-left sm:inline">
              Search or jump to
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          {viewer && (
            <Link
              href="/new"
              className="rounded-control border-line bg-raised/40 text-fg-muted hover:border-accent/40 hover:bg-raised/70 hover:text-fg flex size-9 items-center justify-center border transition-colors"
              title="New repository"
              aria-label="New repository"
            >
              <Icon name="plus" className="size-4" />
            </Link>
          )}
          {suite && (
            <AppsMenu
              current="git"
              domain={SOROI_DOMAIN}
              pinnedApps={pinnedApps}
            />
          )}
          {viewer ? (
            <AccountMenu viewer={viewer} />
          ) : (
            !onLoginPage && (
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
