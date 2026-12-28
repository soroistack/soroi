import { heroSources } from "~/features/landing/demo-sites";
import { BarList } from "~/ui/BarList";
import { LiveDot } from "~/ui/LiveDot";

const items = heroSources.map((source) => ({
  ...source,
  label:
    source.key === "jaan" ? (
      <span className="text-accent font-semibold">jaan</span>
    ) : (
      source.label
    ),
}));

// The page of the site, down to its sources.
export function HeroSite({ opened }: { opened: boolean }) {
  return (
    <div
      data-sheet="site"
      data-out={opened || undefined}
      className="trail-sheet analytics-card rounded-panel bg-surface flex flex-col gap-4 p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-display text-lg font-medium tracking-tight">
          Adru saun
        </p>
        <p className="text-fg-muted inline-flex items-center gap-2 text-sm">
          <LiveDot live />
          23 online now
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">Sources</p>
        <BarList items={items} />
      </div>
    </div>
  );
}
