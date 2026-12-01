import type { AppRouter } from "~/platform/root-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import SuperJSON from "superjson";
import { getBaseUrl } from "~/platform/base-url";

const getIncomingHeaders = createIsomorphicFn()
  .client(() => new Headers())
  .server(() => getRequestHeaders());

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      transformer: SuperJSON,
      url: `${getBaseUrl()}/api/trpc`,
      headers() {
        const headers = new Headers();
        // During SSR the loader calls the API itself, so it passes the visitor's session cookie on.
        const cookie = getIncomingHeaders().get("cookie");
        if (cookie) headers.set("cookie", cookie);
        return headers;
      },
    }),
  ],
});

export const { useTRPC, TRPCProvider } = createTRPCContext<AppRouter>();
