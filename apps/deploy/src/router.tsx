import { rememberForReauth } from "@soroi/suite/reauth-resume";
import { MutationCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { TRPCClientError } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import SuperJSON from "superjson";
import { accountReauthUrl } from "~/features/accounts/accounts";
import { reauthAction } from "~/features/accounts/use-resume-after-reauth";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { NotFound } from "~/features/shell/components/NotFound";
import { trpcClient, TRPCProvider } from "~/platform/trpc-client";

import { routeTree } from "./routeTree.gen";

function needsReauth(data: unknown) {
  return (
    typeof data === "object" &&
    data !== null &&
    "stepUp" in data &&
    data.stepUp === true
  );
}

export function getRouter() {
  const queryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, variables, _result, mutation) => {
        if (error instanceof TRPCClientError && needsReauth(error.data)) {
          rememberForReauth(
            reauthAction(
              mutation.options.mutationKey,
              mutation.options.meta?.reauthOwner,
            ),
            variables,
          );
          window.location.assign(accountReauthUrl(window.location.href));
        }
      },
    }),
    defaultOptions: {
      queries: { staleTime: 30_000 },
      dehydrate: { serializeData: SuperJSON.serialize },
      hydrate: { deserializeData: SuperJSON.deserialize },
    },
  });
  const trpc = createTRPCOptionsProxy({ client: trpcClient, queryClient });

  const router = createRouter({
    routeTree,
    context: { queryClient, trpc },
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
