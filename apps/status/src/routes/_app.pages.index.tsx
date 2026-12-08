import { createFileRoute } from "@tanstack/react-router";
import { PagesPage } from "~/features/pages/components/PagesPage";

export const Route = createFileRoute("/_app/pages/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.pages.list.queryOptions()),
  head: () => ({ meta: [{ title: "Status pages · Soroi Status" }] }),
  component: PagesPage,
});
