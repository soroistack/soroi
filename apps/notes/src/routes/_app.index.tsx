import { createFileRoute } from "@tanstack/react-router";
import { PagesPage } from "~/features/pages/components/PagesPage";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.pages.list.queryOptions()),
  head: () => ({ meta: [{ title: "Pages · Soroi Notes" }] }),
  component: PagesPage,
});
