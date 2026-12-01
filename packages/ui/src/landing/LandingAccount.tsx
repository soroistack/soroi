import { siteUrl } from "@soroi/suite";

import { buttonVariants } from "../buttons/button-variants";

export function LandingAccount({ domain, signInHref }: { domain: string; signInHref: string }) {
  return (
    <section className="border-line bg-surface rounded-panel flex flex-col items-start gap-6 border p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-display text-2xl font-medium tracking-tight">All your dev tools, in one place</h2>
        <p className="text-fg-muted">
          The same people and workspaces in every Soroi app, one sign-in, and ⌘K to switch between them.{" "}
          <a href={siteUrl(domain)} className="text-fg underline underline-offset-4">
            See all the apps
          </a>
          .
        </p>
      </div>
      <a href={signInHref} className={buttonVariants({ variant: "primary", className: "h-11 px-5 text-base" })}>
        Sign in
      </a>
    </section>
  );
}
