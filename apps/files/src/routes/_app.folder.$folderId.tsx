import { createFileRoute } from "@tanstack/react-router";
import { FolderPage } from "~/features/browser/components/FolderPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/folder/$folderId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.nodes.folder.queryOptions({ folderId: params.folderId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.folder.name ?? "Folder"} · Soroi Files` }],
  }),
  component: FolderPage,
});
