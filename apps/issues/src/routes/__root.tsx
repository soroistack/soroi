/// <reference types="vite/client" />
import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import type { SignedInShell } from "~/features/accounts/session";
import type { AppRouter } from "~/platform/root-router";
import { suiteRuntimeScript } from "@soroi/suite/runtime";
import { telemetryScripts } from "@soroi/suite/telemetry";
import { SuiteSwitcher, Toaster } from "@soroi/ui";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  redirect,
  Scripts,
} from "@tanstack/react-router";
import { shellQuery } from "~/features/accounts/session";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { TopBar } from "~/features/shell/components/TopBar";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { NowProvider } from "~/ui/NowProvider";

import appCss from "~/styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
}>()({
  // Soroi Account signs people in and creates workspaces. Issues only shows boards.
  beforeLoad: async ({ location, context }) => {
    const shell = await context.queryClient.fetchQuery(shellQuery);
    // Signed-out visitors see the landing page at "/", but an old issue link ("/?issue=WEB-12") or a
    // filled-in new issue ("/?newTitle=...") asks for the login. The board and the shell render only with a viewer.
    if (
      !shell.viewer &&
      location.pathname === "/" &&
      !("issue" in location.search) &&
      !("newTitle" in location.search)
    )
      return { ...(shell as unknown as SignedInShell), landing: true };
    if (!shell.viewer) throw redirect({ href: accountLoginUrl(location.href) });
    if (!shell.workspace) throw redirect({ href: accountUrl("/welcome") });
    const { viewer, workspace, workspaces, baseUrl } = shell;
    return { viewer, workspace, workspaces, baseUrl, landing: false };
  },
  loader: () => ({ renderedAt: Date.now() }),
  head: () => ({
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/icon.png" },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Soroi Issues" },
      {
        name: "description",
        content:
          "Issues and boards for small teams. Fast, plain, keyboard first.",
      },
    ],
    scripts: [
      suiteRuntimeScript(),
      ...telemetryScripts("issues", SOROI_DOMAIN),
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
  const { viewer, workspace, workspaces, landing } = Route.useRouteContext();
  const { renderedAt } = Route.useLoaderData();
  if (landing) {
    return (
      <RootDocument>
        <Outlet />
      </RootDocument>
    );
  }
  return (
    <RootDocument>
      <NowProvider renderedAt={renderedAt}>
        <div className="flex min-h-dvh flex-col">
          <a
            href="#main"
            className="rounded-control bg-accent text-accent-ink fixed top-2 left-2 z-50 -translate-y-16 px-3 py-2 text-sm transition-transform focus:translate-y-0"
          >
            Skip to content
          </a>
          <TopBar
            viewer={viewer}
            workspace={workspace}
            workspaces={workspaces}
          />
          <main id="main" className="flex w-full flex-1 flex-col py-6 sm:py-8">
            <Outlet />
          </main>
        </div>
        <SuiteSwitcher
          current="issues"
          domain={SOROI_DOMAIN}
          pinnedApps={viewer.pinnedApps}
        />
      </NowProvider>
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
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
