import type { ItemKind } from "@soroi/secrets-crypto";
import { useMemo } from "react";
import { useOpenItems } from "~/features/items/use-open-items";

export interface ItemLabel {
  name: string;
  kind: ItemKind;
}

// Names of items for lists the server builds, such as the rotation list. Empty while locked.
export function useItemLabels(enabled: boolean) {
  const { items } = useOpenItems(enabled);
  return useMemo(
    () =>
      new Map<string, ItemLabel>(
        items.map(({ row, data }) => [
          row.id,
          { name: data.name, kind: data.kind },
        ]),
      ),
    [items],
  );
}
