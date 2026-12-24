import type { LandingAppId } from "./landing-content";
import { appLogos, desktopApps, siteUrl, soroiLogo, suiteApp } from "@soroi/suite";

import { buttonVariants } from "../buttons/button-variants";

export function LandingHeader({ app, domain, signInHref }: { app: LandingAppId; domain: string; signInHref: string }) {
  return (
    <header className="border-line bg-canvas/80 sticky top-0 z-10 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-8">
        <a href={siteUrl(domain)} className="rounded-control shrink-0" aria-label="Soroi home page">
          <img src={soroiLogo} alt="" className="size-7 rounded-md" />
        </a>
        <span className="text-line-strong" aria-hidden>
          /
        </span>
        <a href="/" className="rounded-control flex min-w-0 items-center gap-2.5">
          <img src={appLogos[app]} alt="" className="size-6 rounded-md" />
          <span className="font-display truncate text-base font-medium tracking-tight">Soroi {suiteApp(app).name}</span>
        </a>
        {desktopApps[app] && (
          <a href="#download" className={buttonVariants({ variant: "ghost", className: "ml-auto max-sm:hidden" })}>
            Download
          </a>
        )}
        <a
          href={signInHref}
          className={buttonVariants({ variant: "primary", className: desktopApps[app] ? "max-sm:ml-auto" : "ml-auto" })}
        >
          Sign in
        </a>
      </div>
    </header>
  );
}
