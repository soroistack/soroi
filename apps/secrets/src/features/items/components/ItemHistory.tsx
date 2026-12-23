import type { ItemData } from "@soroi/secrets-crypto";
import type { OpenVault } from "~/features/keys/vault-keys";
import { openItem } from "@soroi/secrets-crypto";
import { Button, Modal } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { primaryValue } from "~/features/items/item-kinds";
import { useTRPC } from "~/platform/trpc-client";
import { formatTime } from "~/ui/format-time";

export function ItemHistory({
  vaultId,
  itemId,
  open,
  onRestore,
  onClose,
}: {
  vaultId: string;
  itemId: string;
  open: OpenVault;
  onRestore: (data: ItemData) => Promise<void>;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const { data: versions = [], isPending } = useQuery(
    trpc.e2e.items.history.queryOptions({ itemId }),
  );

  const opened = versions.map((row) => {
    const key = open.keys.get(row.keyVersion);
    try {
      const data = key
        ? openItem(
            { vaultKey: key, inbox: () => open.inbox(row.keyVersion) },
            { vaultId, itemId, version: row.version },
            row.blob,
          )
        : null;
      return { row, data };
    } catch {
      return { row, data: null };
    }
  });

  return (
    <Modal title="History" onClose={onClose} wide>
      {isPending ? <p className="text-fg-muted text-sm">Loading…</p> : null}
      <ol className="flex flex-col gap-1">
        {opened.map(({ row, data }, index) => (
          <li
            key={row.version}
            className="bg-raised/60 rounded-control flex items-center justify-between gap-3 px-3 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-sm">
                Version {row.version}
                {row.deleted ? " · in trash" : ""}
                {row.source.startsWith("agent:") ? " · by an AI agent" : ""}
              </span>
              <span className="text-fg-muted text-caption truncate">
                {formatTime(row.updatedAt)}
                {data
                  ? ` · ${data.name} · ${"•".repeat(Math.min(primaryValue(data).length, 12))}`
                  : " · cannot open"}
              </span>
            </div>
            {index > 0 && data ? (
              <Button
                variant="secondary"
                onClick={() => void onRestore(data).then(onClose)}
              >
                Restore
              </Button>
            ) : null}
          </li>
        ))}
      </ol>
    </Modal>
  );
}
