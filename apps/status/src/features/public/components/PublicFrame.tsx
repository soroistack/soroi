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
  children,
}: {
  title: string;
  slug: string;
  preview: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      {preview ? (
        <p className="bg-state-warn/15 text-fg text-caption px-4 py-2 text-center">
          Preview. This page is not published, so only members of its workspace
          see it.
        </p>
      ) : null}
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 pt-10 pb-6 sm:px-6">
        <Link
          to="/$slug"
          params={{ slug }}
          className="font-display text-xl font-medium tracking-tight"
        >
          {title}
        </Link>
        <span className="text-fg-subtle text-caption">Status</span>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 pb-16 sm:px-6">
        {children}
      </main>
      <footer className="text-fg-subtle text-caption mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pb-10 sm:px-6">
        <img src={appLogos.status} alt="" className="size-4 rounded" />
        <a href={appUrl("status", SOROI_DOMAIN)} className="hover:text-fg">
          Powered by Soroi Status
        </a>
      </footer>
    </div>
  );
}
