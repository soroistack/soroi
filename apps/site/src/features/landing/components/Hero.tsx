import { ArrowRight } from "lucide-react";
import { brand } from "~/features/brand/brand";
import { readyApps, soonApps } from "~/features/catalog/apps";
import { AppSwitcher } from "~/features/switcher/components/AppSwitcher";
import { buttonClasses } from "~/ui/button-classes";
import { Kbd } from "~/ui/Kbd";

export function Hero() {
  return (
    <section className="grid items-center gap-12 pt-8 sm:pt-16 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16">
      <div className="flex max-w-2xl flex-col gap-6">
        <h1 className="font-display text-4xl leading-tight font-medium tracking-tight sm:text-6xl">
          All your dev tools, in one place
        </h1>
        <p className="text-fg-muted text-lg leading-8">
          Notes, issues, translations, team secrets, analytics, error tracking
          and screen design today. Git hosting and deploys are on the way. Every
          app has the same people and the same workspaces, and{" "}
          <span className="inline-flex translate-y-0.5 gap-1">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>{" "}
          jumps between them.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href={brand.signInHref} className={buttonClasses("primary", "lg")}>
            Sign in
            <ArrowRight className="size-4" />
          </a>
          <a href="#apps" className={buttonClasses("secondary", "lg")}>
            See the apps
          </a>
        </div>
        <p className="text-fg-subtle font-mono text-sm">
          {readyApps.length} apps ready, {soonApps.length} on the way.
        </p>
      </div>
      <AppSwitcher />
    </section>
  );
}
