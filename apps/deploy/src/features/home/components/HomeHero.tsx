import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { OrbitMap } from "~/features/home/components/OrbitMap";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { Kbd } from "~/ui/Kbd";
import { duration, ease } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

// A short welcome next to the orbit map of the user's stack. The quick-launch cards below do the work.
export function HomeHero() {
  const trpc = useTRPC();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  useLiveApps();
  const servers = stack.servers.length;
  const apps = stack.apps.length;
  const showApps = apps > 0;
  const count = showApps ? apps : servers;
  const noun = showApps
    ? apps === 1
      ? "app"
      : "apps"
    : servers === 1
      ? "server"
      : "servers";

  return (
    <section
      aria-labelledby="home-heading"
      className="grid items-center gap-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]"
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
          <NumberTicker value={count} className="font-display text-ion" />{" "}
          {noun} in orbit
        </h1>
        <p className="text-fg-muted max-w-[52ch] text-base">
          {showApps
            ? `On ${servers} ${servers === 1 ? "server" : "servers"}. Push to deploy, or add what you need in one step.`
            : servers === 0
              ? "Launch a server, a database, a domain or storage in one step. Orbit picks sensible defaults and shows the price first."
              : "Put your apps on it: many small apps share one server. Or set up a whole project with one price and one approval."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {servers > 0 ? (
            <Link
              to="/apps/new"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Plus />
              New app
            </Link>
          ) : (
            <Link
              to="/launch"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Sparkles />
              Set up a project
            </Link>
          )}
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
      <div className="relative order-first min-h-48 w-full md:order-none">
        <OrbitMap stack={stack} />
      </div>
    </section>
  );
}
