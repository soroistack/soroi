import type { ReactNode } from "react";
import { useContext, useRef } from "react";
import { desktopApps, desktopSystems } from "@soroi/suite";

import { LandingAppContext } from "../landing-app-context";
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
  const app = useContext(LandingAppContext);
  return (
    <section ref={root} className="relative px-4 sm:px-8">
      <h1 className="trail-title font-display pt-8 font-semibold sm:pt-12">{title}</h1>
      <div className="flex flex-col gap-6 pt-6 pb-10 sm:flex-row sm:items-center sm:justify-between lg:pb-14">
        <p className="text-fg-muted max-w-md text-lg leading-7">{lead}</p>
        <div className="flex flex-col gap-3 self-start sm:self-auto">
          <div className="flex gap-3">
            <a
              href={signInHref}
              className="rounded-control bg-accent text-accent-ink inline-flex h-12 items-center px-7 whitespace-nowrap text-base font-semibold transition-opacity duration-150 hover:opacity-85"
            >
              {signInLabel}
            </a>
            {app && desktopApps[app] && (
              <a
                href="#download"
                className="rounded-control bg-accent/12 text-accent hover:bg-accent/20 inline-flex h-12 items-center px-7 whitespace-nowrap text-base font-semibold transition-colors duration-150"
              >
                Download
              </a>
            )}
          </div>
          <div className="text-fg-muted flex flex-col gap-1 text-sm">
            {app && desktopApps[app] && <p>In the browser and on {desktopSystems(app)}</p>}
            <p>
              Works with{" "}
              <a
                href="#mcp"
                className="text-fg hover:text-accent underline underline-offset-4 transition-colors duration-150"
              >
                your AI agent
              </a>
            </p>
          </div>
        </div>
      </div>
      {children}
      <TrailThreads root={root} shown={shown} />
    </section>
  );
}
