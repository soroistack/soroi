import type { KeyboardEvent } from "react";
import type { OrbitSelection } from "~/features/home/components/orbit-selection";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { prefetchPaletteLists } from "~/features/command-palette/palette-prefetch";
import {
  DOKKR_APP_ID,
  useDokkrApp,
} from "~/features/dokkr-host/components/use-dokkr-app";
import { OrbitFocusPanel } from "~/features/home/components/OrbitFocusPanel";
import { OrbitMap } from "~/features/home/components/OrbitMap";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { Kbd } from "~/ui/Kbd";
import { NumberTicker } from "~/ui/NumberTicker";

// The visible copy of a map target. Both drawings are in the page; CSS hides one.
function visibleTarget(id: string) {
  return [
    ...document.querySelectorAll<SVGGElement>(`[data-orbit-target="${id}"]`),
  ].find((node) => node.checkVisibility());
}

// A short welcome above the orbit map of the user's stack and its detail card.
export function HomeHero({ selection }: { selection: OrbitSelection }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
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

  const select = (next: OrbitSelection) =>
    void navigate({
      to: "/",
      search: (prev) => ({ ...prev, focus: next.focus, app: next.app }),
      resetScroll: false,
    });
  // A click on the map or the systems list opens that thing's page. The side panel stays the overview.
  const open = (next: OrbitSelection) => {
    if (next.app && next.app !== DOKKR_APP_ID) {
      void navigate({ to: "/apps/$appId", params: { appId: next.app } });
      return;
    }
    const serverId = next.app === DOKKR_APP_ID ? dokkr?.serverId : next.focus;
    if (serverId && stack.servers.some((server) => server.id === serverId)) {
      void navigate({ to: "/servers/$serverId", params: { serverId } });
      return;
    }
    if (next.focus) void navigate({ to: "/databases" });
  };
  // Closing returns the keyboard to the planet that opened the card.
  const close = () => {
    const opener = selection.focus;
    select({});
    if (opener) visibleTarget(opener)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && selection.focus) {
      event.stopPropagation();
      close();
    }
  };

  return (
    <section aria-labelledby="home-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 max-lg:order-2">
        <div className="flex max-w-[60ch] flex-col gap-2">
          <h1
            id="home-heading"
            className="font-display text-fg text-[1.625rem] leading-[1.1] font-medium tracking-tight sm:text-[2.25rem]"
          >
            <NumberTicker value={count} className="font-display text-ion" />{" "}
            {noun} in Dokkr
          </h1>
          <p className="text-fg-muted text-base">
            {showApps
              ? `On ${servers} ${servers === 1 ? "server" : "servers"}. Push to main and it deploys.`
              : servers === 0
                ? "Start with one app server. Then add your apps from GitHub. Many small apps share one server."
                : "Put your apps on it: many small apps share one server."}
          </p>
        </div>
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
              to="/servers/new"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Plus />
              New server
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            {...prefetchOnIntent(() => prefetchPaletteLists(queryClient, trpc))}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Jump anywhere
            <span className="flex gap-1 max-sm:hidden">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
        </div>
      </div>
      {empty ? (
        <div className="max-lg:order-1">
          <OrbitMap stack={stack} selection={selection} onSelect={open} />
        </div>
      ) : (
        <div
          className="grid items-start gap-4 max-lg:order-1 lg:grid-cols-[minmax(0,1fr)_22rem]"
          onKeyDown={onKeyDown}
        >
          <OrbitMap stack={stack} selection={selection} onSelect={open} />
          <OrbitFocusPanel
            stack={stack}
            selection={selection}
            onSelect={open}
            onClose={close}
          />
        </div>
      )}
    </section>
  );
}
