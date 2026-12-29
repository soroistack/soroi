/// <reference types="vite/client" />
import sansFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { createRootRoute } from "@tanstack/react-router";
import { getSession } from "~/features/session/functions";
import { RootDocument } from "~/features/shell/components/RootDocument";

import appCss from "~/styles.css?url";

export const Route = createRootRoute({
  loader: () => getSession(),
  staleTime: Infinity,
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
          "Free games for Linux, Windows and macOS. One Soroi account for all of them.",
      },
    ],
  }),
  component: RootDocument,
});
