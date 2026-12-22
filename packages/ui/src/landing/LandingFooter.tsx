import type { LandingAppId } from "./landing-content";
import { DESKTOP_URL, siteUrl, soroiLogo, STATUS_URL, suiteApp } from "@soroi/suite";

export function LandingFooter({ app, domain, signInHref }: { app: LandingAppId; domain: string; signInHref: string }) {
  return (
    <footer className="border-line text-fg-subtle flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
      <span className="flex items-center gap-2">
        <img src={soroiLogo} alt="" className="size-5 rounded" />
        Soroi {suiteApp(app).name}
      </span>
      <span className="flex gap-5">
        <a href={siteUrl(domain)} className="hover:text-fg">
          All apps
        </a>
        <a href={DESKTOP_URL} className="hover:text-fg">
          Desktop apps
        </a>
        <a href={STATUS_URL} className="hover:text-fg">
          Status
        </a>
        <a href={signInHref} className="hover:text-fg">
          Sign in
        </a>
      </span>
    </footer>
  );
}
