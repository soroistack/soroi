import type { ReactNode } from "react";

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-chip border-line bg-raised text-fg-muted shadow-kbd inline-flex h-5 min-w-5 items-center justify-center border px-1.5 font-mono text-xs">
      {children}
    </kbd>
  );
}
