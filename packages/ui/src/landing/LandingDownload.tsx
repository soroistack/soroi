import type { LandingAppId } from "./landing-content";
import { desktopApps, desktopPackageUrl, suiteApp } from "@soroi/suite";

import { desktopShots } from "./desktop-shots";
import { installCommands } from "./install-commands";
import { InstallCommand } from "./InstallCommand";
import { landingContent } from "./landing-content";

// Every version of the app in one place. An app that is only on the web has no such section.
export function LandingDownload({ app, signInHref }: { app: LandingAppId; signInHref: string }) {
  const desktopPackage = desktopApps[app];
  if (!desktopPackage) return null;
  const { name } = suiteApp(app);
  const shot = desktopShots[app];
  const link = "text-fg hover:text-accent font-medium underline underline-offset-4 transition-colors duration-150";
  return (
    <section id="download" className="grid scroll-mt-20 items-start gap-10 lg:grid-cols-2 lg:gap-16">
      <div className="flex min-w-0 flex-col gap-6">
        <h2 className="font-display text-3xl leading-tight font-medium tracking-tight sm:text-4xl">Download {name}</h2>
        <p className="text-fg-muted text-lg leading-8">{landingContent[app].desktop}</p>
        <div className="flex flex-col gap-3">
          {installCommands(desktopPackage).map(([system, command]) => (
            <InstallCommand key={system} system={system} command={command} />
          ))}
        </div>
        <p className="text-fg-muted">
          In the browser there is nothing to install,{" "}
          <a href={signInHref} className={link}>
            sign in
          </a>
          . Settings and changes of the desktop app are on{" "}
          <a href={desktopPackageUrl(desktopPackage)} className={link}>
            its own page
          </a>
          .
        </p>
      </div>
      {shot && (
        <img
          src={shot.src}
          alt={shot.alt}
          width={shot.width}
          height={shot.height}
          loading="lazy"
          className="rounded-panel shadow-menu h-auto w-full"
        />
      )}
    </section>
  );
}
