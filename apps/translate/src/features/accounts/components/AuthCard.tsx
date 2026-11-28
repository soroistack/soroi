import type { ReactNode } from "react";
import { Logo } from "~/features/shell/components/Logo";

export function AuthCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2.5">
          <Logo className="size-8" />
          <span className="font-display text-lg font-medium tracking-tight">
            Soroi Translate
          </span>
        </div>
        <div className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-5 border p-6">
          <h1 className="font-display text-xl font-medium tracking-tight">
            {title}
          </h1>
          {children}
        </div>
        <p className="text-fg-muted text-sm">{footer}</p>
      </div>
    </main>
  );
}
