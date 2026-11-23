import type { Page } from "../app/types";
import { openPalette } from "../palette/store";
import { buttonClasses } from "../ui/buttonClasses";
import { Icon } from "../ui/Icon";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { AccountMenu } from "./AccountMenu";
import { Logo } from "./Logo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { currentWorkspace } from "./currentWorkspace";

const navItem = "flex h-9 items-center rounded-control border px-3 text-sm transition-colors";

export function TopBar({ page }: { page: Page }) {
  const viewer = page.viewer;
  // Repositories opens the current workspace, so it follows the switcher.
  const workspace = viewer ? currentWorkspace(page, viewer) : "";
  const nav = [
    { label: "Repositories", href: `/${workspace}`, active: page.kind === "home" || (page.kind === "namespace" && page.data.namespace.slug === workspace) },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/75 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-control">
          <Logo />
          <span className={`font-display text-base font-medium tracking-tight ${viewer ? "hidden lg:inline" : "hidden sm:inline"}`}>{page.instance.name}</span>
        </Link>
        {viewer && (
          <>
            <span className="text-line-strong select-none">/</span>
            <WorkspaceSwitcher page={page} viewer={viewer} />
          </>
        )}
        {viewer && (
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={n.active ? "page" : undefined}
                className={`${navItem} ${n.active ? "border-line-strong bg-raised/70 text-fg" : "border-transparent text-fg-muted hover:bg-raised/50 hover:text-fg"}`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => openPalette("commands")}
            aria-label="Search or jump to"
            className="flex size-9 cursor-pointer items-center justify-center gap-2.5 rounded-control border border-line bg-raised/40 text-sm text-fg-subtle transition-colors hover:border-accent/40 hover:bg-raised/70 hover:text-fg-muted sm:w-64 sm:justify-start sm:pr-1.5 sm:pl-3"
          >
            <Icon name="search" className="size-4" />
            <span className="hidden flex-1 text-left sm:inline">Search or jump to</span>
            <span className="hidden items-center gap-1 sm:flex">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          {viewer ? (
            <>
              <Link
                href="/new"
                className="flex size-9 items-center justify-center rounded-control border border-line bg-raised/40 text-fg-muted transition-colors hover:border-accent/40 hover:bg-raised/70 hover:text-fg"
                title="New repository"
                aria-label="New repository"
              >
                <Icon name="plus" className="size-4" />
              </Link>
              <AccountMenu viewer={viewer} />
            </>
          ) : (
            page.kind !== "login" && (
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
