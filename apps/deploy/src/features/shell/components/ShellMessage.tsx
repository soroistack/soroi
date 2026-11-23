import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

interface ShellMessageProps {
  code: string;
  title: string;
  children: ReactNode;
  tone: "danger" | "flare";
  actions: ReactNode;
}

// The full-page message of the 404 and error pages: a lost signal, a code, a title and actions.
export function ShellMessage({
  code,
  title,
  children,
  tone,
  actions,
}: ShellMessageProps) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-6 px-4 py-24 sm:px-8">
      <div aria-hidden className="relative size-20">
        <div className="border-line-strong absolute inset-0 rounded-full border border-dashed" />
        <div className="absolute inset-0 animate-[spin_12s_linear_infinite] motion-reduce:animate-none">
          <span
            className={cn(
              "absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full",
              tone === "danger"
                ? "bg-danger shadow-[0_0_10px_var(--color-danger)]"
                : "bg-flare shadow-[0_0_10px_var(--color-flare)]",
            )}
          />
        </div>
        <span className="border-line bg-raised/60 absolute inset-[30%] rounded-full border" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-fg-subtle font-mono text-xs">{code}</p>
        <h1 className="font-display text-4xl leading-tight font-medium tracking-tight">
          {title}
        </h1>
        <div className="text-fg-muted flex flex-col gap-2">{children}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </main>
  );
}
