import type { ReactNode } from "react";
import type { Page } from "../app/types";
import { useShortcuts } from "../keyboard/useShortcuts";
import { CommandPalette } from "../palette/CommandPalette";
import { TopBar } from "./TopBar";

export function Shell({ page, pending, children }: { page: Page; pending: boolean; children: ReactNode }) {
  useShortcuts();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="fixed top-2 left-2 z-50 -translate-y-16 rounded-control bg-accent px-3 py-2 text-sm text-accent-ink transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      <div
        className={`fixed inset-x-0 top-0 z-50 h-0.5 bg-accent shadow-glow-accent transition-opacity duration-300 ${pending ? "opacity-100" : "opacity-0"}`}
      />
      <TopBar page={page} />
      <main id="main" className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-8">
        {children}
      </main>
      <CommandPalette page={page} />
    </div>
  );
}
