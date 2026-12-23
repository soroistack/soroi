import type { SuiteWorkspace } from "@soroi/suite";
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import type { Viewer } from "~/features/accounts/accounts";
import type { AppRouter } from "~/platform/root-router";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { telemetryScripts } from "@soroi/suite/telemetry";
/// <reference types="vite/client" />
import { SuiteSwitcher } from "@soroi/ui";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { shellQuery } from "~/features/accounts/session";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { TopBar } from "~/features/shell/components/TopBar";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { NowContext } from "~/ui/now-context";

import appCss from "~/styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
  viewer: Viewer | null;
  workspaces: SuiteWorkspace[];
  baseUrl: string;
}>()({
  beforeLoad: ({ context }) => context.queryClient.ensureQueryData(shellQuery),
  loader: () => ({ renderedAt: Date.now() }),
  head: () => ({
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Soroi Analytics" },
      {
        name: "description",
        content:
          "All your apps in one simple view. Cookieless analytics with no consent banner.",
      },
    ],
    scripts: [
      suiteRuntimeScript(),
      ...telemetryScripts("analytics", SOROI_DOMAIN),
    ],
  }),
  // A failed shell load replaces the whole page, so the error page brings its own document.
  errorComponent: (props) => (
    <RootDocument>
      <main className="flex min-h-dvh flex-col">
        <ErrorPage {...props} />
      </main>
    </RootDocument>
  ),
  component: RootComponent,
});

function RootComponent() {
  const { viewer, workspaces } = Route.useRouteContext();
  const { renderedAt } = Route.useLoaderData();
  const isHome = useLocation({ select: ({ pathname }) => pathname === "/" });
  // The landing page brings its own header.
  if (!viewer && isHome) {
    return (
      <RootDocument>
        <Outlet />
      </RootDocument>
    );
  }
  return (
    <RootDocument>
      <NowContext value={renderedAt}>
        <div className="flex min-h-dvh flex-col">
          <a
            href="#main"
            className="rounded-control bg-accent text-accent-ink fixed top-2 left-2 z-50 -translate-y-16 px-3 py-2 text-sm transition-transform focus:translate-y-0"
          >
            Skip to content
          </a>
          <TopBar viewer={viewer} workspaces={workspaces} />
          <main
            id="main"
            className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8 sm:py-8"
          >
            <Outlet />
          </main>
        </div>
        <SuiteSwitcher
          current="analytics"
          domain={SOROI_DOMAIN}
          pinnedApps={viewer?.pinnedApps}
        />
      </NowContext>
    </RootDocument>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
