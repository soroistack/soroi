import type { ReactNode } from "react";
import { appLogos } from "@soroi/suite";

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
        <img src={appLogos.account} alt="" className="size-6 rounded-md" />
        <span className="font-display text-base font-medium tracking-tight">
          Soroi Account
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
