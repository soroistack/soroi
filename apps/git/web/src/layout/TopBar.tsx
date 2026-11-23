import type { Page } from "../app/types";
import { openPalette } from "../palette/store";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { AccountMenu } from "./AccountMenu";
import { Logo } from "./Logo";

export function TopBar({ page }: { page: Page }) {
  const viewer = page.viewer;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Logo />
          <span className="hidden sm:inline">{page.instance.name}</span>
        </Link>
        <button
          onClick={() => openPalette("commands")}
          className="ml-auto flex h-8 w-full max-w-64 items-center justify-between rounded-md border border-line bg-panel px-2.5 text-sm text-faint hover:border-line-strong"
        >
          <span>Search or jump to</span>
          <Kbd>⌘K</Kbd>
        </button>
        {viewer ? (
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/new"
              className="flex size-8 items-center justify-center rounded-md border border-line-strong text-lg leading-none text-muted hover:bg-hover hover:text-fg"
              title="New repository (n)"
              aria-label="New repository"
            >
              +
            </Link>
            <AccountMenu viewer={viewer} />
          </div>
        ) : (
          page.kind !== "login" && (
            <Link href="/login" className="flex h-8 shrink-0 items-center rounded-md px-2.5 whitespace-nowrap text-sm text-muted hover:bg-hover hover:text-fg">
              Log in
            </Link>
          )
        )}
      </div>
    </header>
  );
}
