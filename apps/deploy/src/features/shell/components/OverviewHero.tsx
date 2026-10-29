import type { LinkProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Rocket } from "lucide-react";
import { motion } from "motion/react";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { Globe } from "~/features/globe/components/Globe";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { Kbd } from "~/ui/Kbd";
import { duration, ease } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

export function OverviewHero() {
  const trpc = useTRPC();
  const { data: locations } = useSuspenseQuery(
    trpc.locations.list.queryOptions(),
  );
  const inOrbit = locations.reduce((sum, l) => sum + l.serverCount, 0);
  const zones = new Set(locations.map((l) => l.networkZone)).size;
  const globeLocations = locations.map((l) => ({
    code: l.code,
    city: l.city,
    country: l.country,
    lat: l.lat,
    lng: l.lng,
    satellites: l.serverCount,
  }));

  return (
    <section
      aria-labelledby="overview-heading"
      className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.slow, ease: ease.out }}
        className="order-2 flex flex-col gap-6 lg:order-1"
      >
        <h1
          id="overview-heading"
          className="font-display text-fg text-[2.25rem] leading-[1.05] font-medium tracking-tight sm:text-[3.25rem]"
        >
          <NumberTicker value={inOrbit} className="font-display text-ion" />{" "}
          {inOrbit === 1 ? "server" : "servers"} in orbit
        </h1>
        <p className="text-fg-muted max-w-[46ch] text-base">
          {inOrbit === 0
            ? `Nothing launched yet. Pick any of ${locations.length} locations across Europe, the US and Singapore, and Orbit takes it from there.`
            : `Running across ${locations.length} locations. Hover a marker to see what orbits it.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={"/servers/new" as LinkProps["to"]}
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            <Rocket />
            Launch server
          </Link>
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Jump anywhere
            <span className="flex gap-1 max-sm:hidden">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
        </div>
        <dl className="border-line flex gap-8 border-t pt-5">
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle text-xs">Locations</dt>
            <dd className="text-fg font-mono text-xl">{locations.length}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle text-xs">Network zones</dt>
            <dd className="text-fg font-mono text-xl">{zones}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle text-xs">Databases</dt>
            <dd className="text-fg font-mono text-xl">0</dd>
          </div>
        </dl>
      </motion.div>
      <div className="relative order-1 aspect-[12/5] w-full lg:order-2 lg:aspect-square lg:max-h-[620px]">
        <Globe locations={globeLocations} />
      </div>
    </section>
  );
}
