/// <reference types="vite/client" />
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";
import sansFont from "@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url";
import monoFont from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { telemetryScripts } from "@soroi/suite/telemetry";
import { createRootRouteWithContext } from "@tanstack/react-router";
import { RootDocument } from "~/features/shell/components/RootDocument";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import appCss from "~/styles.css?url";

const DESCRIPTION =
  "Quick HTML prototypes. Your AI agent makes several options, you fix the small things by dragging, and you share them with a link.";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
}>()({
  head: () => ({
    links: [
      { rel: "stylesheet", href: appCss },
      // The Latin fonts load with the page, so text does not reflow when they swap in.
      ...[sansFont, monoFont].map((href) => ({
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
      { title: "Soroi Design" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Soroi Design" },
      { property: "og:description", content: DESCRIPTION },
    ],
    scripts: [
      suiteRuntimeScript(),
      ...telemetryScripts("design", SOROI_DOMAIN),
    ],
  }),
  component: RootDocument,
});
