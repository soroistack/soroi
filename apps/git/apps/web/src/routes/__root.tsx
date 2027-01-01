/// <reference types="vite/client" />
import type { SuiteAppId } from "@soroi/suite/urls";
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import type { Viewer } from "~/features/accounts/accounts";
import type { SuiteLinks } from "~/features/accounts/suite-links";
import type { Workspace } from "~/features/workspaces/workspaces";
import type { AppRouter } from "~/platform/root-router";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { telemetryScripts } from "@soroi/suite/telemetry";
import { AppIntro } from "@soroi/ui";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { finishIntro, getShell } from "~/features/accounts/session";
import { gitFeatures } from "~/features/landing/git-features";
import { CommandPalette } from "~/features/palette/components/CommandPalette";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { TopBar } from "~/features/shell/components/TopBar";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { NowContext } from "~/ui/now-context";

import appCss from "~/styles.css?url";

// A visitor's theme lives in localStorage. It goes on <html> before the page paints, so it never flashes.
const themeScript = `try{var t=localStorage.getItem("theme");if(!document.documentElement.dataset.theme&&(t==="light"||t==="dark"))document.documentElement.dataset.theme=t}catch(e){}`;

const tagline =
  "Minimal Git hosting. Push, review and merge, with nothing extra. Self-host it as one binary.";

const suiteTagline =
  "Minimal Git hosting. Push, review and merge, with nothing extra.";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
  viewer: Viewer | null;
  recentSignIn: boolean;
  workspaces: Workspace[];
  activeWorkspace: string | null;
  pinnedApps: SuiteAppId[];
  firstOpen: boolean;
  instanceName: string;
  baseUrl: string;
  suite: SuiteLinks | null;
}>()({
  beforeLoad: () => getShell(),
  // "2 min ago" labels render from this time on the server and in hydration.
  loader: () => ({ renderedAt: Date.now() }),
  head: ({ match }) => ({
    // Link previews. Crawlers load pages without a session, so private repos never reach them.
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      {
        name: "theme-color",
        content: "#f2f8fc",
        media: "(prefers-color-scheme: light)",
      },
      {
        name: "theme-color",
        content: "#040915",
        media: "(prefers-color-scheme: dark)",
      },
      { title: match.context.instanceName },
      {
        name: "description",
        content: match.context.suite ? suiteTagline : tagline,
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: match.context.instanceName },
      { property: "og:title", content: match.context.instanceName },
      {
        property: "og:description",
        content: match.context.suite ? suiteTagline : tagline,
      },
      {
        property: "og:url",
        content: match.context.baseUrl + match.pathname,
      },
      { property: "og:image", content: `${match.context.baseUrl}/og.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: [
      suiteRuntimeScript(),
      { children: themeScript },
      ...telemetryScripts("git", SOROI_DOMAIN),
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
  const { viewer, instanceName, pinnedApps, firstOpen, suite } =
    Route.useRouteContext();
  const { renderedAt } = Route.useLoaderData();
  const pathname = useLocation({ select: (l) => l.pathname });
  const theme = viewer && viewer.theme !== "system" ? viewer.theme : undefined;
  if (suite && !viewer && pathname === "/")
    return (
      <RootDocument>
        <NowContext value={renderedAt}>
          <Outlet />
        </NowContext>
      </RootDocument>
    );
  return (
    <RootDocument theme={theme}>
      <NowContext value={renderedAt}>
        <div className="flex min-h-dvh flex-col">
          <a
            href="#main"
            className="rounded-control bg-accent text-accent-ink fixed top-2 left-2 z-50 -translate-y-16 px-3 py-2 text-sm transition-transform focus:translate-y-0"
          >
            Skip to content
          </a>
          <TopBar
            viewer={viewer}
            instanceName={instanceName}
            pinnedApps={pinnedApps}
            onLoginPage={pathname === "/login"}
          />
          <AppIntro
            app="git"
            firstOpen={firstOpen}
            description="Soroi Git hosts your repositories. Push over SSH or HTTPS, review merge requests line by line, and connect the CI you already run."
            features={gitFeatures.slice(0, 4)}
            onDone={finishIntro}
          />
          <main id="main" className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-8">
            <Outlet />
          </main>
          <CommandPalette />
        </div>
      </NowContext>
    </RootDocument>
  );
}

function RootDocument({
  theme,
  children,
}: {
  theme?: string;
  children: ReactNode;
}) {
  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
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
