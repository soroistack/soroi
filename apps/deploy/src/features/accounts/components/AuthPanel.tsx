import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { GlassPanel } from "~/ui/GlassPanel";

interface AuthPanelProps {
  title: ReactNode;
  description?: ReactNode;
  // Links under the panel, e.g. "No account? Sign up".
  footer?: ReactNode;
  children: ReactNode;
}

export function AuthPanel({
  title,
  description,
  footer,
  children,
}: AuthPanelProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-16">
      <Link
        to="/"
        className="font-display text-fg self-start text-lg font-medium tracking-tight"
      >
        Soroi Deploy
      </Link>
      <GlassPanel brackets className="flex flex-col gap-6 p-5 sm:p-6">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-fg text-[1.625rem] leading-tight font-medium tracking-tight">
            {title}
          </h1>
          {description ? (
            <p className="text-fg-muted text-sm">{description}</p>
          ) : null}
        </header>
        {children}
      </GlassPanel>
      {footer ? (
        <div className="text-fg-muted flex flex-col gap-2 text-sm">
          {footer}
        </div>
      ) : null}
    </main>
  );
}
