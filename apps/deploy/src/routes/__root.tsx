/// <reference types="vite/client" />
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import type { AppRouter } from "~/platform/root-router";
import { Tooltip } from "@base-ui/react/tooltip";
import sansFont from "@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url";
import monoFont from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url";
import displayFont from "@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { earlyClickScript } from "~/features/approvals/components/use-early-click";
import { CommandPalette } from "~/features/command-palette/components/CommandPalette";
import { AppShell } from "~/features/shell/components/AppShell";
import { Toaster } from "~/ui/Toaster";

import appCss from "~/styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
}>()({
  head: () => ({
    scripts: [suiteRuntimeScript(), earlyClickScript()],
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
      { name: "color-scheme", content: "dark" },
      { name: "theme-color", content: "#0b1020" },
      { title: "Soroi Deploy" },
      {
        name: "description",
        content: "Your apps on your own server.",
      },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <MotionConfig reducedMotion="user">
        <Tooltip.Provider>
          <AppShell>
            <Outlet />
          </AppShell>
          <CommandPalette />
          <Toaster />
        </Tooltip.Provider>
      </MotionConfig>
    </RootDocument>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body className="antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}
