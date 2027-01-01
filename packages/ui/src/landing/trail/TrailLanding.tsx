import type { ReactNode } from "react";
import type { LandingAppId } from "../landing-content";
import { desktopApps, siteUrl, soroiLogo, STATUS_URL, suiteApp } from "@soroi/suite";

import { LandingAppContext } from "../landing-app-context";
import { LandingDownload } from "../LandingDownload";

const nav = "text-fg-muted hover:text-fg flex min-h-11 items-center transition-colors duration-150";

// The frame of a Trail landing page: header, the sections of the app and the footer.
// The page needs trail.css and a section with the id "changes".
export function TrailLanding({
  app,
  domain,
  signInHref,
  signInLabel = "Sign in",
  children,
}: {
  app: LandingAppId;
  domain: string;
  signInHref: string;
  signInLabel?: string;
  children: ReactNode;
}) {
  const desktop = app in desktopApps;
  return (
    <div className="trail mx-auto max-w-screen-2xl overflow-x-clip">
      <header className="flex h-16 items-center gap-6 px-4 font-medium sm:px-8">
        <a href={siteUrl(domain)} className="mr-auto flex items-center gap-2.5">
          <img src={soroiLogo} alt="" className="size-7 rounded-md" />
          <span className="font-display text-base tracking-tight">Soroi {suiteApp(app).name}</span>
        </a>
        <a href="#changes" className={`${nav} max-sm:hidden`}>
          Changes
        </a>
        {desktop && (
          <a href="#download" className={`${nav} max-sm:hidden`}>
            Download
          </a>
        )}
        <a href={signInHref} className={nav}>
          {signInLabel}
        </a>
      </header>
      <main>
        <LandingAppContext value={app}>{children}</LandingAppContext>
        {desktop && (
          <div className="px-4 pt-28 sm:px-8 sm:pt-44">
            <LandingDownload app={app} signInHref={signInHref} />
          </div>
        )}
      </main>
      <footer className="mt-24 flex flex-wrap items-center gap-x-8 px-4 pb-8 text-sm font-medium sm:px-8">
        <span className="text-fg-muted mr-auto py-3">One login, the same people and one MCP server for every Soroi app</span>
        <a href={siteUrl(domain)} className={nav}>
          All apps
        </a>
        {desktop && (
          <a href="#download" className={nav}>
            Download
          </a>
        )}
        <a href={STATUS_URL} className={nav}>
          Status
        </a>
      </footer>
    </div>
  );
}
