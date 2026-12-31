import type { ReactNode } from "react";

// A finished file: a small sheet with its type on it, and what is inside.
export function FileTile({
  type,
  name,
  children,
}: {
  type: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex items-center gap-4 p-4">
      <span aria-hidden className="docs-file bg-accent text-accent-ink">
        {type}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="font-medium break-words">{name}</p>
        <p className="text-fg-muted text-sm">{children}</p>
      </div>
    </div>
  );
}
