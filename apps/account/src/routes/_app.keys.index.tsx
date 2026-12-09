import { createFileRoute } from "@tanstack/react-router";
import { KeysPage } from "~/features/keys/components/KeysPage";

export const Route = createFileRoute("/_app/keys/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.keys.list.queryOptions()),
  head: () => ({ meta: [{ title: "Keys · Soroi Account" }] }),
  component: KeysPage,
});
