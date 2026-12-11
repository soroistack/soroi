import { createFileRoute } from "@tanstack/react-router";
import { PersonalVaultPage } from "~/features/items/components/PersonalVaultPage";

export const Route = createFileRoute("/_app/personal")({
  loader: async ({ context }) => {
    const [, pull] = await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.e2e.account.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.e2e.sync.pull.queryOptions({}),
      ),
    ]);
    const personal = pull.vaults.find((vault) => vault.kind === "personal");
    if (personal) {
      await context.queryClient.ensureQueryData(
        context.trpc.shares.list.queryOptions({ vaultId: personal.id }),
      );
    }
  },
  head: () => ({ meta: [{ title: "Personal · Soroi Secrets" }] }),
  component: PersonalVaultPage,
});
