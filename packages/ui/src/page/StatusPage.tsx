import type { ReactNode } from "react";

import { cn } from "../class-names";

// The full-page message of the 404 and error pages: an orbit with a signal dot, a code, a title,
// a text and actions. Every Soroi app uses it, so these pages look the same everywhere.
export function StatusPage({
  code,
  title,
  tone,
  children,
  detail,
  actions,
  className,
}: {
  code: string;
  title: ReactNode;
  tone: "accent" | "danger";
  children?: ReactNode;
  detail?: string | null;
  actions: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-6 px-4 py-24 sm:px-8",
        className,
      )}
    >
      <div aria-hidden className="relative size-20">
        <div className="border-line-strong absolute inset-0 rounded-full border border-dashed" />
        <div className="absolute inset-0 animate-[spin_12s_linear_infinite] motion-reduce:animate-none">
          <span
            className={cn(
              "absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-current shadow-[0_0_10px_currentColor]",
              tone === "danger" ? "text-danger" : "text-accent",
            )}
          />
        </div>
        <span className="border-line bg-raised/60 absolute inset-6 rounded-full border" />
      </div>
      <div className="flex w-full flex-col gap-2">
        <p className="text-fg-subtle font-mono text-xs">{code}</p>
        <h1 className="font-display text-3xl leading-tight font-medium tracking-tight break-words sm:text-4xl">
          {title}
        </h1>
        {children ? (
          <div className="text-fg-muted flex flex-col gap-2">{children}</div>
        ) : null}
        {detail ? (
          <p className="text-fg-subtle border-line rounded-control mt-2 border px-3 py-2 font-mono text-xs break-words">
            {detail}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}
