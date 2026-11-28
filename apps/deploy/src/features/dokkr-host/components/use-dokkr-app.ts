import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// Dokkr as a built-in app on its own server, for the platform owner. Null for everyone else.
export function useDokkrApp() {
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.dokkrHost.app.queryOptions()).data;
}

export type DokkrApp = NonNullable<ReturnType<typeof useDokkrApp>>;

export const DOKKR_APP_ID = "dokkr";
