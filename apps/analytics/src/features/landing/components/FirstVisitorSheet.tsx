import { AreaSheet } from "~/features/landing/components/AreaSheet";
import { heroDays } from "~/features/landing/demo-sites";
import { TrendChart } from "~/ui/TrendChart";

const nobody = heroDays.map(() => 0);

// The chart of a new site, as the last sheet.
export function FirstVisitorSheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="first" data-sheet="first" className="mx-auto w-full max-w-6xl">
      <AreaSheet className="flex flex-col gap-10 px-5 pt-10 pb-10 sm:px-12 sm:pt-14 sm:pb-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="trail-title font-display font-semibold">
            Waiting for the first visitor
          </h2>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 lg:mb-2 lg:self-auto"
          >
            Sign in
          </a>
        </div>
        <TrendChart days={heroDays} primary={nobody} secondary={nobody} />
      </AreaSheet>
    </section>
  );
}
