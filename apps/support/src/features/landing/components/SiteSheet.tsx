import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The script tag of the widget, with an empty key.
export function SiteSheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="site" data-sheet="site" className="mx-auto w-full max-w-5xl">
      <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-8 px-5 pt-12 pb-10 sm:px-14 sm:pt-18 sm:pb-14">
        <h2 className="trail-title font-display font-semibold">
          One line on your site
        </h2>
        <p className="bg-raised rounded-control p-5 font-mono text-sm leading-7 break-words sm:p-6 sm:text-base sm:leading-8">
          &lt;script src=&quot;{appUrl("support", SOROI_DOMAIN, "/widget.js")}
          &quot; data-key=&quot;
          <span className="trail-caret trail-blink support-key" />
          &quot; defer&gt;&lt;/script&gt;
        </p>
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-md text-lg leading-8">
            Your key is there after you sign in. The chat also has a link of its
            own, if you have no site.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
}
