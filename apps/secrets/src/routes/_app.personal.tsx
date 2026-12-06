import { createFileRoute } from "@tanstack/react-router";
import { PersonalVaultPage } from "~/features/items/components/PersonalVaultPage";

export const Route = createFileRoute("/_app/personal")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.e2e.account.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.e2e.sync.pull.queryOptions({}),
      ),
    ]),
  head: () => ({ meta: [{ title: "Personal · Soroi Secrets" }] }),
  component: PersonalVaultPage,
});
