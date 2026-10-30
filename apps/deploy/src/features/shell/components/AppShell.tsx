import type { ReactNode } from "react";
import { useMatch, useMatches } from "@tanstack/react-router";
import "~/features/shell/shell";
import { AssistantPanel } from "~/features/assistant/components/AssistantPanel";
import { MobileNav } from "~/features/shell/components/MobileNav";
import { RouteTransition } from "~/features/shell/components/RouteTransition";
import { Sidebar } from "~/features/shell/components/Sidebar";
import { TopBar } from "~/features/shell/components/TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  const bare = useMatches({
    select: (matches) =>
      matches.some((match) => match.staticData.shell === false),
  });
  // The shell needs the `_app` loader's data. A signed-out visitor at "/" sees the landing
  // page, and a URL outside every route shows a bare "not found".
  const signedIn = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user !== null,
  });

  if (bare || !signedIn) return <RouteTransition>{children}</RouteTransition>;

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="rounded-control bg-ion text-ion-ink fixed top-2 left-2 z-[60] -translate-y-16 px-3 py-2 text-sm transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div
          id="main"
          className="flex flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0"
        >
          <RouteTransition>{children}</RouteTransition>
        </div>
      </div>
      <MobileNav />
      <AssistantPanel />
    </div>
  );
}
