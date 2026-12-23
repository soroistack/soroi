/// <reference types="vite/client" />
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";
import sansFont from "@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url";
import monoFont from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url";
import displayFont from "@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { telemetryScripts } from "@soroi/suite/telemetry";
import { createRootRouteWithContext } from "@tanstack/react-router";
import { viewerTimeZone } from "~/features/session/time-zone";
import { RootDocument } from "~/features/shell/components/RootDocument";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import appCss from "~/styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
}>()({
  loader: () => ({ zone: viewerTimeZone() }),
  staleTime: Infinity,
  head: () => ({
    links: [
      { rel: "stylesheet", href: appCss },
      // The Latin fonts load with the page, so text does not reflow when they swap in.
      ...[displayFont, sansFont, monoFont].map((href) => ({
        rel: "preload",
        href,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous" as const,
      })),
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: "Soroi Monitor" },
      {
        name: "description",
        content:
          "Errors from your apps, uptime checks and public status pages, in one place.",
      },
    ],
    scripts: [
      suiteRuntimeScript(),
      ...telemetryScripts("monitor", SOROI_DOMAIN),
    ],
  }),
  component: RootDocument,
});
