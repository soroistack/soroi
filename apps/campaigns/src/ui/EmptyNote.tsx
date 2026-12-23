import type { ReactNode } from "react";

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="bg-surface/70 rounded-panel text-fg-muted px-5 py-8 text-center text-sm">
      {children}
    </p>
  );
}
