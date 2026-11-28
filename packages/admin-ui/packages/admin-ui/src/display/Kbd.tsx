import type { ReactNode } from "react";

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="border-line bg-muted text-fg-muted rounded-chip inline-flex h-5 min-w-5 items-center justify-center border px-1 font-sans text-xs">
      {children}
    </kbd>
  );
}
