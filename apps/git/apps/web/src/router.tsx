import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import SuperJSON from "superjson";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { NotFound } from "~/features/shell/components/NotFound";
import { trpcClient, TRPCProvider } from "~/platform/trpc-client";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000 },
      dehydrate: { serializeData: SuperJSON.serialize },
      hydrate: { deserializeData: SuperJSON.deserialize },
    },
  });
  const trpc = createTRPCOptionsProxy({ client: trpcClient, queryClient });

  const router = createRouter({
    routeTree,
    context: {
      queryClient,
      trpc,
      viewer: null,
      recentSignIn: false,
      workspaces: [],
      activeWorkspace: null,
      pinnedApps: [],
      firstOpen: false,
      instanceName: "Soroi Git",
      baseUrl: "",
      suite: null,
    },
    defaultPreload: "intent",
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ErrorPage,
    scrollRestoration: true,
    Wrap: (props) => (
      <TRPCProvider
        trpcClient={trpcClient}
        queryClient={queryClient}
        {...props}
      />
    ),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
