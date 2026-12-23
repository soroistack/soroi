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
import { RootDocument } from "~/features/shell/components/RootDocument";
import { getBaseUrl } from "~/platform/base-url";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import appCss from "~/styles.css?url";

const DESCRIPTION =
  "Your app's texts in every language, with the reason for every change.";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
}>()({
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
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: "Soroi Translate" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Soroi Translate" },
      { property: "og:description", content: DESCRIPTION },
      // Link previews need an absolute image URL.
      { property: "og:image", content: `${getBaseUrl()}/og.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: [
      suiteRuntimeScript(),
      ...telemetryScripts("translate", SOROI_DOMAIN),
    ],
  }),
  component: RootDocument,
});
