import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { PageSidebar } from "~/features/pages/components/PageSidebar";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { Logo } from "~/features/shell/components/Logo";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { WorkspaceSwitcher } from "~/features/shell/components/WorkspaceSwitcher";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-line bg-canvas/80 z-40 shrink-0 border-b backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link
            to="/"
            className="rounded-control flex shrink-0 items-center gap-2.5"
          >
            <Logo />
            <span className="font-display hidden text-base font-medium tracking-tight sm:inline">
              Soroi Notes
            </span>
          </Link>
          <span className="text-line-strong hidden sm:inline" aria-hidden>
            /
          </span>
          <WorkspaceSwitcher session={session} />
          <div className="ml-auto flex items-center gap-2">
            <CommandPalette />
            <UserMenu user={session.user} />
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <PageSidebar />
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
