import type { ItemData } from "@soroi/secrets-crypto";
import type { PulledItem, PulledVault } from "~/features/items/vault-types";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { decryptItems } from "~/features/items/items-client";
import { useUnlocked } from "~/features/keys/keys-store";
import { openVault } from "~/features/keys/vault-keys";
import { useTRPC } from "~/platform/trpc-client";

export interface OpenItem {
  vault: PulledVault;
  vaultName: string;
  row: PulledItem;
  data: ItemData;
}

// Every item this browser can open, for lists the server cannot build: search and rotation names.
// Empty while the keys are locked.
export function useOpenItems(enabled: boolean) {
  const trpc = useTRPC();
  const unlocked = useUnlocked();
  const { data, isPending } = useQuery({
    ...trpc.e2e.sync.pull.queryOptions({}),
    enabled: enabled && unlocked !== null,
  });
  const items = useMemo(() => {
    if (!data || !unlocked) return [];
    return data.vaults.flatMap((vault) => {
      const open = openVault(vault, unlocked.keys);
      if (!open) return [];
      const vaultName = vault.kind === "personal" ? "Personal" : vault.name;
      return decryptItems(vault, open).flatMap(({ row, data: item }) =>
        item && row.deletedAt === null
          ? [{ vault, vaultName, row, data: item }]
          : [],
      );
    });
  }, [data, unlocked]);
  return { items, locked: unlocked === null, loading: isPending };
}
