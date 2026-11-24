import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { MrTab } from "~/features/merge-requests/merge-requests";
import type { AppRouter } from "~/platform/root-router";
import { notFound } from "@tanstack/react-router";
import { orNotFound } from "~/platform/not-found";

// The loader of the three merge request tabs. The number must be digits, like /merge_requests/12.
export async function loadMrPage(
  context: { queryClient: QueryClient; trpc: TRPCOptionsProxy<AppRouter> },
  params: { ns: string; name: string; number: string },
  tab: MrTab,
) {
  if (!/^\d+$/.test(params.number)) throw notFound();
  const data = await orNotFound(
    context.queryClient.ensureQueryData(
      context.trpc.mergeRequests.page.queryOptions({
        ns: params.ns,
        name: params.name,
        number: Number(params.number),
        tab,
      }),
    ),
  );
  return {
    title: `${data.mergeRequest.title} · !${data.mergeRequest.number}`,
  };
}
