import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import {
  BAKERY,
  orderPageBars,
  uptimeAfter,
} from "~/features/landing/demo-bakery";

const bars = orderPageBars(52);

// The order page of the hero, weeks later: 90 days with one red bar.
export function BadDaySheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="day" data-sheet="day" className="mx-auto w-full max-w-6xl">
      <div className="mon-sheet flex flex-col gap-10 px-5 pt-12 pb-10 sm:px-12 sm:pt-16 sm:pb-14">
        <h2 className="trail-title font-display font-semibold">
          One bad day in 90
        </h2>
        <div className="mon-days">
          <DayBars bars={bars} labels />
        </div>
        <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-xl text-lg leading-8">
            {BAKERY} was up {formatUptime(uptimeAfter(90))} of the time, and
            everyone can see when it was not. Add an address and your own 90
            days start.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
          >
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
}
