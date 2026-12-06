import { useQuery, useQueryClient } from "@tanstack/react-query";
import { migrateVault } from "~/features/items/items-client";
import { useUnlocked } from "~/features/keys/keys-store";
import { trpcClient } from "~/platform/trpc-client";

// Projects from before end-to-end encryption move as soon as one of their members unlocks.
// The server cannot do it alone: only browsers hold the members' keys.
export function MoveServerSealed() {
  const unlocked = useUnlocked();
  const queryClient = useQueryClient();
  useQuery({
    queryKey: ["move-server-sealed", unlocked?.accountId],
    enabled: unlocked !== null,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { vaults } = await trpcClient.e2e.sync.pull.query({});
      let moved = 0;
      for (const vault of vaults.filter((row) => row.keyVersion === null)) {
        try {
          await migrateVault({
            vaultId: vault.id,
            account: unlocked!.keys,
            accountId: unlocked!.accountId,
            memberIds: vault.memberIds,
          });
          moved++;
        } catch (error) {
          // Another member may have moved it at the same moment. The next unlock tries again.
          console.error(`Could not encrypt ${vault.name}`, error);
        }
      }
      if (moved > 0) await queryClient.invalidateQueries();
      return moved;
    },
  });
  return null;
}
