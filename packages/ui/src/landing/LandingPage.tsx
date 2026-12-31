import type { ReactNode } from "react";
import type { LandingAppId } from "./landing-content";
import type { LandingShots } from "./landing-shot";
import { desktopApps, desktopSystems } from "@soroi/suite";

import { buttonVariants } from "../buttons/button-variants";
import { landingContent } from "./landing-content";
import { LandingAccount } from "./LandingAccount";
import { LandingChanges } from "./LandingChanges";
import { LandingDetail } from "./LandingDetail";
import { LandingDownload } from "./LandingDownload";
import { LandingFeatures } from "./LandingFeatures";
import { LandingFooter } from "./LandingFooter";
import { LandingHeader } from "./LandingHeader";
import { LandingImage } from "./LandingImage";

// What signed-out people see at "/" of an app. Sign-up is closed, so the only action is signing in.
export function LandingPage({
  app,
  domain,
  signInHref,
  shots,
  extraAction,
}: {
  app: LandingAppId;
  domain: string;
  signInHref: string;
  shots: LandingShots;
  // A second hero link next to Sign in, e.g. a page that sells one part of the app.
  extraAction?: ReactNode;
}) {
  const content = landingContent[app];
  return (
    <>
      <LandingHeader app={app} domain={domain} signInHref={signInHref} />
      <main className="mx-auto flex max-w-7xl flex-col gap-24 px-4 pb-10 sm:gap-32 sm:px-8">
        <section className="flex flex-col gap-10 pt-10 sm:gap-14 sm:pt-20">
          <div className="flex max-w-3xl flex-col items-start gap-6">
            <h1 className="font-display text-4xl leading-tight font-medium tracking-tight sm:text-6xl">
              {content.title}
            </h1>
            <p className="text-fg-muted max-w-2xl text-lg leading-8">{content.lead}</p>
            <div className="flex flex-wrap items-center gap-3">
              <a href={signInHref} className={buttonVariants({ variant: "primary", className: "h-11 px-5 text-base" })}>
                Sign in
              </a>
              {desktopApps[app] && (
                <a href="#download" className={buttonVariants({ variant: "secondary", className: "h-11 px-5 text-base" })}>
                  Download
                </a>
              )}
              {extraAction}
            </div>
            {desktopApps[app] && <p className="text-fg-muted text-sm">In the browser and on {desktopSystems(app)}</p>}
          </div>
          <LandingImage shot={shots.main} alt={content.mainAlt} eager />
        </section>
        <LandingFeatures features={content.features} />
        <LandingDetail detail={content.detail} shot={shots.detail} />
        <LandingDownload app={app} signInHref={signInHref} />
        <LandingChanges />
        <LandingAccount domain={domain} signInHref={signInHref} />
        <LandingFooter app={app} domain={domain} signInHref={signInHref} />
      </main>
    </>
  );
}
