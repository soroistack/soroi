import type { AppRouter } from "~/platform/root-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
  createTRPCClient,
  httpBatchLink,
  httpSubscriptionLink,
  loggerLink,
  splitLink,
} from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import SuperJSON from "superjson";
import { getBaseUrl } from "~/platform/base-url";
import { clientEnv } from "~/platform/client-env";
import {
  WORKSPACE_CONNECTION_PARAM,
  WORKSPACE_HEADER,
} from "~/platform/workspace-request";

// The workspace the browser acts on. Null uses the user's default workspace.
let requestWorkspaceId: string | null = null;

export function setRequestWorkspace(workspaceId: string | null) {
  requestWorkspaceId = workspaceId;
}

const getIncomingHeaders = createIsomorphicFn()
  .client(() => new Headers())
  .server(() => getRequestHeaders());

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    loggerLink({
      enabled: (op) =>
        clientEnv.VITE_APP_ENV === "development" ||
        (op.direction === "down" && op.result instanceof Error),
      colorMode: clientEnv.VITE_APP_ENV === "development" ? "css" : "none",
    }),
    // Subscriptions (action progress, live metrics) stream over SSE. The browser sends the session cookie.
    splitLink({
      condition: (op) => op.type === "subscription",
      true: httpSubscriptionLink({
        transformer: SuperJSON,
        url: `${getBaseUrl()}/api/trpc`,
        eventSourceOptions: { withCredentials: true },
        // EventSource cannot send headers, so the workspace goes in the URL.
        connectionParams: () =>
          requestWorkspaceId
            ? { [WORKSPACE_CONNECTION_PARAM]: requestWorkspaceId }
            : null,
      }),
      false: httpBatchLink({
        transformer: SuperJSON,
        url: `${getBaseUrl()}/api/trpc`,
        headers() {
          const headers = new Headers();
          headers.set("x-trpc-source", "dokkr-web");
          const cookie = getIncomingHeaders().get("cookie");
          if (cookie) headers.set("cookie", cookie);
          if (requestWorkspaceId) {
            headers.set(WORKSPACE_HEADER, requestWorkspaceId);
          }
          return headers;
        },
      }),
    }),
  ],
});

export const { useTRPC, TRPCProvider } = createTRPCContext<AppRouter>();
