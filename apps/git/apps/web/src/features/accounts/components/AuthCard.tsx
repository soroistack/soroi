import type { ReactNode } from "react";
import { panel } from "~/ui/panel";

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-sm pt-6 sm:pt-16">
      <div className={`${panel} p-5 sm:p-6`}>
        <h1 className="font-display text-2xl font-medium tracking-tight">
          {title}
        </h1>
        {subtitle && <p className="text-fg-muted mt-1.5 text-sm">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
