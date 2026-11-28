import { createFileRoute } from "@tanstack/react-router";
import { PeoplePage } from "~/features/people/components/PeoplePage";

export const Route = createFileRoute("/_app/people/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.people.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "People · Soroi Account" }] }),
  component: PeoplePage,
});
