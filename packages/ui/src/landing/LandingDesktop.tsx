import type { LandingAppId } from "./landing-content";
import { desktopAppUrl, suiteApp } from "@soroi/suite";

import { buttonVariants } from "../buttons/button-variants";

export function LandingDesktop({ app, text }: { app: LandingAppId; text: string }) {
  return (
    <section className="grid items-start gap-6 lg:grid-cols-3 lg:gap-16">
      <h2 className="font-display text-2xl font-medium tracking-tight">On your computer too</h2>
      <div className="flex flex-col items-start gap-5 lg:col-span-2">
        <p className="text-fg-muted max-w-2xl">
          Soroi {suiteApp(app).name} for Linux and macOS. {text}
        </p>
        <a href={desktopAppUrl(app)} className={buttonVariants({ variant: "secondary" })}>
          Get the desktop app
        </a>
      </div>
    </section>
  );
}
