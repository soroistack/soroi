import type { ReactNode } from "react";
import { useRef } from "react";

import { TrailThreads } from "./TrailThreads";

// The top of a Trail landing page: the title with a TrailWord, one line of text and the demo.
// Threads are drawn to the sheets in `shown`, so the demo decides when each one appears.
export function TrailHero({
  title,
  lead,
  signInHref,
  signInLabel = "Sign in",
  shown,
  children,
}: {
  title: ReactNode;
  lead: string;
  signInHref: string;
  // The text of the button, for an app that opens without an account.
  signInLabel?: string;
  shown: string[];
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  return (
    <section ref={root} className="relative px-4 sm:px-8">
      <h1 className="trail-title font-display pt-8 font-semibold sm:pt-12">{title}</h1>
      <div className="flex flex-col gap-6 pt-6 pb-10 sm:flex-row sm:items-center sm:justify-between lg:pb-14">
        <p className="text-fg-muted max-w-md text-lg leading-7">{lead}</p>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-12 items-center self-start px-7 text-base font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
        >
          {signInLabel}
        </a>
      </div>
      {children}
      <TrailThreads root={root} shown={shown} />
    </section>
  );
}
