import { rememberForReauth } from "@soroi/suite/reauth-resume";
import { MutationCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import SuperJSON from "superjson";
import { accountReauthUrl } from "~/features/accounts/accounts";
import {
  needsReauth,
  reauthAction,
} from "~/features/accounts/use-resume-after-reauth";
import { approvingHref } from "~/features/approvals/approvals";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { NotFound } from "~/features/shell/components/NotFound";
import { trpcClient, TRPCProvider } from "~/platform/trpc-client";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, variables, _result, mutation) => {
        if (needsReauth(error)) {
          const backTo = mutation.options.meta?.approval
            ? approvingHref(window.location.href, variables)
            : window.location.href;
          rememberForReauth(
            reauthAction(
              mutation.options.mutationKey,
              mutation.options.meta?.reauthOwner,
            ),
            variables,
            backTo,
          );
          window.location.assign(accountReauthUrl(backTo));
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
