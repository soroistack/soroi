import { createFileRoute } from "@tanstack/react-router";
import { FilePage } from "~/features/preview/components/FilePage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/file/$fileId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.nodes.get.queryOptions({ id: params.fileId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.item.name ?? "File"} · Soroi Files` }],
  }),
  component: FilePage,
});
