import type { ReactNode } from "react";
import { appLogos } from "@soroi/suite";
import { appUrl } from "@soroi/suite/urls";
import { Link } from "@tanstack/react-router";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The public page has no app header: it belongs to the workspace, not to Soroi.
export function PublicFrame({
  title,
  slug,
  preview,
  aside,
  children,
}: {
  title: string;
  slug: string;
  preview: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div data-public-page className="flex min-h-dvh flex-col">
      {preview ? (
        <p className="bg-state-warn/15 text-fg text-caption px-4 py-2 text-center">
          Preview. This page is not published, so only members of its workspace
          see it.
        </p>
      ) : null}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-5 pt-8 pb-4 sm:px-6">
        <Link
          to="/$slug"
          params={{ slug }}
          className="font-display text-base font-medium tracking-tight"
        >
          {title}
        </Link>
        <span className="text-fg-subtle text-caption tabular-nums">
          {aside}
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-14 px-5 pt-10 pb-20 sm:px-6">
        {children}
      </main>
      <footer className="text-fg-subtle text-caption mx-auto flex w-full max-w-4xl items-center gap-2 px-5 pb-10 sm:px-6">
        <img src={appLogos.monitor} alt="" className="size-4 rounded" />
        <a href={appUrl("monitor", SOROI_DOMAIN)} className="hover:text-fg">
          Powered by Soroi Monitor
        </a>
      </footer>
    </div>
  );
}

export function PublicSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 px-1">
        <h2 className="text-fg-muted text-caption font-medium">{title}</h2>
        {aside ? (
          <span className="text-fg-subtle text-caption">{aside}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}
