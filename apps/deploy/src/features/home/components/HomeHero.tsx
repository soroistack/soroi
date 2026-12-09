import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { prefetchPaletteLists } from "~/features/command-palette/palette-prefetch";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { LaunchPad } from "~/features/home/components/LaunchPad";
import { StackCards } from "~/features/home/components/StackCards";
import { StackHealthLine } from "~/features/home/components/StackHealthLine";
import { useT } from "~/features/i18n/use-t";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { Kbd } from "~/ui/Kbd";
import { NumberTicker } from "~/ui/NumberTicker";

// A short welcome with a one-line health check above the server cards.
export function HomeHero() {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  useLiveApps();
  const servers = stack.servers.length;
  const dokkr = useDokkrApp();
  const apps = stack.apps.length + (dokkr?.serverId ? 1 : 0);
  const showApps = apps > 0;
  const count = showApps ? apps : servers;
  const noun = showApps
    ? apps === 1
      ? "app"
      : "apps"
    : servers === 1
      ? "server"
      : "servers";
  const empty = servers === 0 && stack.databases.length === 0;

  return (
    <section aria-labelledby="home-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-[60ch] flex-col gap-2">
          <h1
            id="home-heading"
            className="font-display text-fg text-[1.625rem] leading-[1.1] font-medium tracking-tight sm:text-[2.25rem]"
          >
            <NumberTicker value={count} className="font-display text-ion" />{" "}
            {t("home.homeHero.inSoroiDeploy", { noun })}
          </h1>
          {showApps ? (
            <StackHealthLine stack={stack} />
          ) : (
            <p className="text-fg-muted text-base">
              {servers === 0
                ? "Start with one app server. Then add your apps from GitHub. Many small apps share one server."
                : "Put your apps on it: many small apps share one server."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {servers > 0 ? (
            <Link
              to="/apps/new"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Plus />
              {t("home.homeHero.newApp")}
            </Link>
          ) : (
            <Link
              to="/servers/new"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Plus />
              {t("home.homeHero.newServer")}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            {...prefetchOnIntent(() => prefetchPaletteLists(queryClient, trpc))}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            {t("home.homeHero.jumpAnywhere")}
            <span className="flex gap-1 max-sm:hidden">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
        </div>
      </div>
      {empty ? <LaunchPad /> : <StackCards stack={stack} />}
    </section>
  );
}
