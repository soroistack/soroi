import type { QueryClient } from "@tanstack/react-query";
import type { useTRPC } from "~/platform/trpc-client";

// Starts loading the lists behind the palette's resource commands. Opening the palette by
// button or ⌘K calls it first, so the commands are usually there when it shows.
export function prefetchPaletteLists(
  queryClient: QueryClient,
  trpc: ReturnType<typeof useTRPC>,
) {
  void queryClient.prefetchQuery(trpc.apps.list.queryOptions());
  void queryClient.prefetchQuery(trpc.servers.list.queryOptions());
  void queryClient.prefetchQuery(trpc.networks.list.queryOptions());
  void queryClient.prefetchQuery(trpc.firewalls.list.queryOptions());
  void queryClient.prefetchQuery(trpc.volumes.list.queryOptions());
}
