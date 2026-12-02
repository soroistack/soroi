import type { AppRouter } from "~/platform/root-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { createTRPCClient, httpBatchLink, httpLink } from "@trpc/client";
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

// For saves sent while the tab closes: keepalive lets the request finish after the page is gone.
// The browser allows about 64 KB per keepalive request, enough for one design.
export const keepaliveClient = createTRPCClient<AppRouter>({
  links: [
    httpLink({
      transformer: SuperJSON,
      url: `${getBaseUrl()}/api/trpc`,
      fetch: (url, init) => fetch(url, { ...init, keepalive: true }),
    }),
  ],
});

export const { useTRPC, useTRPCClient, TRPCProvider } =
  createTRPCContext<AppRouter>();
