import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { Globe } from "~/features/globe/components/Globe";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { Kbd } from "~/ui/Kbd";
import { duration, ease } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

// A short welcome with the globe. The quick-launch cards below do the work.
export function HomeHero() {
  const trpc = useTRPC();
  const { data: locations } = useSuspenseQuery(
    trpc.locations.list.queryOptions(),
  );
  const inOrbit = locations.reduce((sum, l) => sum + l.serverCount, 0);
  const globeLocations = locations.map((l) => ({
    code: l.code,
    city: l.city,
    country: l.country,
    lat: l.lat,
    lng: l.lng,
    satellites: l.serverCount + l.databaseCount,
  }));

  return (
    <section
      aria-labelledby="home-heading"
      className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]"
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.slow, ease: ease.out }}
        className="flex flex-col gap-5"
      >
        <h1
          id="home-heading"
          className="font-display text-fg text-[1.625rem] leading-[1.1] font-medium tracking-tight sm:text-[2.25rem]"
        >
          <NumberTicker value={inOrbit} className="font-display text-ion" />{" "}
          {inOrbit === 1 ? "server" : "servers"} in orbit
        </h1>
        <p className="text-fg-muted max-w-[52ch] text-base">
          {inOrbit === 0
            ? "Launch a server, a database, a domain or storage in one step. Orbit picks sensible defaults and shows the price first."
            : "Add what you need in one step, or set up a whole project with one price and one approval."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/launch"
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            <Sparkles />
            Set up a project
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
      </motion.div>
      <div className="relative order-first aspect-[5/2] w-full md:order-none md:aspect-square md:max-h-72 lg:max-h-80">
        <Globe locations={globeLocations} />
      </div>
    </section>
  );
}
