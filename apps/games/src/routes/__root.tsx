/// <reference types="vite/client" />
import sansFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { createRootRoute } from "@tanstack/react-router";
import { RootDocument } from "~/features/shell/components/RootDocument";

import appCss from "~/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    scripts: [suiteRuntimeScript()],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "preload",
        href: sansFont,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous" as const,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "dark" },
      { title: "Soroi Games" },
      {
        name: "description",
        content:
          "Free games you can play in the browser or download for Windows, macOS and Linux.",
      },
      { property: "og:site_name", content: "Soroi Games" },
      { property: "og:title", content: "Soroi Games" },
      {
        property: "og:image",
        content: "https://games.soroi.dev/films/kickback.jpg",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RootDocument,
});
