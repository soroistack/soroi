import type { ReactNode } from "react";
import { Logo } from "~/features/shell/components/Logo";

export function SharedHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="bg-surface flex h-14 shrink-0 items-center gap-3 px-4">
      <a href="/" className="flex items-center gap-2 text-sm font-medium">
        <Logo />
        Soroi Design
      </a>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}
