import type { ItemKind } from "@soroi/secrets-crypto";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { decryptItems } from "~/features/items/items-client";
import { useUnlocked } from "~/features/keys/keys-store";
import { openVault } from "~/features/keys/vault-keys";
import { useTRPC } from "~/platform/trpc-client";

export interface ItemLabel {
  name: string;
  kind: ItemKind;
}

// Names of end-to-end items for lists the server builds, such as the rotation list.
// Empty while the keys are locked.
export function useItemLabels(enabled: boolean) {
  const trpc = useTRPC();
  const unlocked = useUnlocked();
  const { data } = useQuery({
    ...trpc.e2e.sync.pull.queryOptions({}),
    enabled: enabled && unlocked !== null,
  });
  return useMemo(() => {
    const labels = new Map<string, ItemLabel>();
    if (!data || !unlocked) return labels;
    for (const vault of data.vaults) {
      const open = openVault(vault, unlocked.keys);
      if (!open) continue;
      for (const { row, data: item } of decryptItems(vault, open)) {
        if (item) labels.set(row.id, { name: item.name, kind: item.kind });
      }
    }
    return labels;
  }, [data, unlocked]);
}
