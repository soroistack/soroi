import { createFileRoute } from "@tanstack/react-router";
import { AlbumsPage } from "~/features/albums/components/AlbumsPage";

export const Route = createFileRoute("/_app/albums/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.albums.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Albums · Soroi Photos" }] }),
  component: AlbumsPage,
});
