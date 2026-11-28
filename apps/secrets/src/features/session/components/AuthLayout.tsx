import type { ReactNode } from "react";
import { Logo } from "~/features/shell/components/Logo";

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-16">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="font-display text-base font-medium tracking-tight">
          Kura
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-medium tracking-tight">
          {title}
        </h1>
        {description ? <p className="text-fg-muted">{description}</p> : null}
      </div>
      {children}
    </main>
  );
}
