import type { ReactNode } from "react";
import type { Page } from "../app/types";
import { useShortcuts } from "../keyboard/useShortcuts";
import { CommandPalette } from "../palette/CommandPalette";
import { TopBar } from "./TopBar";

export function Shell({ page, pending, children }: { page: Page; pending: boolean; children: ReactNode }) {
  useShortcuts(page);
  return (
    <div className="min-h-screen">
      <div className={`fixed inset-x-0 top-0 z-40 h-0.5 bg-accent transition-opacity duration-300 ${pending ? "opacity-100" : "opacity-0"}`} />
      <TopBar page={page} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      <CommandPalette page={page} />
    </div>
  );
}
