import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

type Context = { queryClient: QueryClient; trpc: TRPCOptionsProxy<AppRouter> };

// A ?photo= link renders the viewer with its info on the first paint. A missing photo just shows no info.
export async function prefetchPhoto(
  context: Context,
  photo: string | undefined,
) {
  if (!photo || !/^[0-9a-f-]{36}$/.test(photo)) return;
  await context.queryClient.prefetchQuery(
    context.trpc.media.get.queryOptions({ id: photo }),
  );
}
