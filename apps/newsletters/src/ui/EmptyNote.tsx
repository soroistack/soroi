import type { ReactNode } from "react";

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-fg-muted">{children}</p>;
}
