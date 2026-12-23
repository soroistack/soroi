import { createFileRoute } from "@tanstack/react-router";
import { ListLayout } from "~/features/threads/components/ListLayout";
import { folderOptions, searchOptions } from "~/features/threads/list-options";

export const Route = createFileRoute("/_app/mail/_list")({
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient, trpc }, deps }) => {
    await (deps.q
      ? queryClient.ensureInfiniteQueryData(searchOptions(trpc, deps.q))
      : queryClient.ensureInfiniteQueryData(folderOptions(trpc, deps)));
  },
  component: ListLayout,
});
