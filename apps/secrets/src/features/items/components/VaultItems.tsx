import type { ItemData } from "@soroi/secrets-crypto";
import type { Unlocked } from "~/features/keys/keys-store";
import { useEffect, useMemo, useRef, useState } from "react";
import { passkeysOf } from "@soroi/secrets-crypto";
import {
  Button,
  buttonVariants,
  cn,
  focusFindField,
  useFindShortcut,
} from "@soroi/ui";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileUp, KeyRound, Lock, Plus, Search, TimerReset } from "lucide-react";
import { toast } from "sonner";
import { ItemForm } from "~/features/items/components/ItemForm";
import { ItemHistory } from "~/features/items/components/ItemHistory";
import { ItemRow } from "~/features/items/components/ItemRow";
import { RotateBanner } from "~/features/items/components/RotateBanner";
import {
  decryptItems,
  grantPendingMembers,
  saveItem,
} from "~/features/items/items-client";
import { lock } from "~/features/keys/keys-store";
import { openVault } from "~/features/keys/vault-keys";
import { ImportCodes } from "~/features/otp/components/ImportCodes";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { SharesList } from "~/features/shares/components/SharesList";
import { useTRPC } from "~/platform/trpc-client";

export function VaultItems({
  vaultId,
  unlocked,
}: {
  vaultId: string;
  unlocked: Unlocked;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const pull = trpc.e2e.sync.pull.queryOptions({});
  const { data } = useSuspenseQuery(pull);
  const vault = data.vaults.find((row) => row.id === vaultId);
  const open = useMemo(
    () => (vault ? openVault(vault, unlocked.keys) : null),
    [vault, unlocked],
  );
  const items = useMemo(
    () => (vault && open ? decryptItems(vault, open) : []),
    [vault, open],
  );
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(searchBox.current));
  const [showTrash, setShowTrash] = useState(false);
  const [editing, setEditing] = useState<{
    id?: string;
    version: number;
    data: ItemData | null;
  } | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [sharing, setSharing] = useState<{
    id: string;
    data: ItemData;
  } | null>(null);
  const names = useMemo(
    () =>
      new Map(
        items.flatMap((item) =>
          item.data ? [[item.row.id, item.data.name] as const] : [],
        ),
      ),
    [items],
  );

  const pendingCount = vault?.pendingMembers.length ?? 0;
  // Members who got access while nobody with the key was online get it from the next member who opens the vault.
  useEffect(() => {
    if (!vault || !open || pendingCount === 0) return;
    grantPendingMembers(vault, open)
      .then((granted) =>
        granted > 0
          ? queryClient.invalidateQueries({ queryKey: pull.queryKey })
          : undefined,
      )
      .catch(() => undefined);
  }, [vault, open, pendingCount, queryClient, pull.queryKey]);

  if (!vault) return null;
  if (!open) {
    return (
      <div className="bg-surface rounded-panel text-fg-muted flex flex-col items-center gap-3 px-6 py-16 text-center">
        <KeyRound className="text-fg-subtle size-8" />
        <p>
          You have access, but no copy of this vault&apos;s key yet. It arrives
          when another member opens the vault.
        </p>
      </div>
    );
  }

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: pull.queryKey });
  async function write(input: {
    id?: string;
    version: number;
    before: ItemData | null;
    data: ItemData;
    deleted?: boolean;
  }) {
    try {
      await saveItem({
        vault: vault!,
        open: open!,
        itemId: input.id,
        baseVersion: input.version,
        before: input.before,
        data: input.data,
        deleted: input.deleted,
      });
    } finally {
      await refresh();
    }
  }

  const needle = query.trim().toLowerCase();
  const visible = items
    .filter((item) => (item.row.deletedAt !== null) === showTrash)
    .filter(
      (item) =>
        !needle ||
        !item.data ||
        [item.data.name, item.data.username, ...item.data.urls].some((text) =>
          text.toLowerCase().includes(needle),
        ),
    )
    .sort((a, b) => (a.data?.name ?? "").localeCompare(b.data?.name ?? ""));
  const trashCount = items.filter((item) => item.row.deletedAt !== null).length;

  return (
    <div className="flex flex-col gap-4">
      {vault.rotateDue ? (
        <RotateBanner
          vault={vault}
          open={open}
          unlocked={unlocked}
          onDone={refresh}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <label className="bg-surface rounded-control flex h-10 min-w-48 flex-1 items-center gap-2 px-3">
          <Search className="text-fg-subtle size-4" />
          <input
            ref={searchBox}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names, usernames and sites"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setShowTrash(!showTrash)}
          className={cn(
            "rounded-control text-fg-muted hover:text-fg h-10 cursor-pointer px-3 text-sm",
            showTrash && "bg-raised text-fg",
          )}
        >
          Trash{trashCount > 0 ? ` · ${trashCount}` : ""}
        </button>
        <Button variant="secondary" onClick={lock}>
          <Lock />
          Lock
        </Button>
        {vault.canEdit && !vault.rotateDue ? (
          <Link
            to="/import"
            search={{ vault: vault.id }}
            className={buttonVariants({ variant: "secondary" })}
          >
            <FileUp />
            Import passwords
          </Link>
        ) : null}
        {vault.canEdit && !vault.rotateDue ? (
          <Button variant="secondary" onClick={() => setImporting(true)}>
            <TimerReset />
            Import 2FA codes
          </Button>
        ) : null}
        {vault.canEdit && !vault.rotateDue ? (
          <Button
            variant="primary"
            onClick={() => setEditing({ version: 0, data: null })}
          >
            <Plus />
            Add item
          </Button>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <div className="bg-surface rounded-panel text-fg-muted flex flex-col items-center gap-3 px-6 py-16 text-center">
          <KeyRound className="text-fg-subtle size-8" />
          <p>
            {showTrash
              ? "The trash is empty. Items stay here for 30 days."
              : needle
                ? "Nothing matches."
                : "No items yet. Add logins, API keys, env files and notes. They are encrypted before they leave this browser."}
          </p>
        </div>
      ) : (
        <ul className="bg-surface rounded-panel flex flex-col px-3 py-1">
          {visible.map((item) => (
            <ItemRow
              key={item.row.id}
              item={item}
              canEdit={vault.canEdit && !vault.rotateDue}
              onEdit={(itemData) =>
                setEditing({
                  id: item.row.id,
                  version: item.row.version,
                  data: itemData,
                })
              }
              onTrash={(itemData) =>
                void write({
                  id: item.row.id,
                  version: item.row.version,
                  before: itemData,
                  data: itemData,
                  deleted: true,
                })
                  .then(() =>
                    toast.success(`Moved ${itemData.name} to the trash`),
                  )
                  .catch((error: Error) => toast.error(error.message))
              }
              onRestore={(itemData) =>
                void write({
                  id: item.row.id,
                  version: item.row.version,
                  before: itemData,
                  data: itemData,
                })
                  .then(() => toast.success(`Restored ${itemData.name}`))
                  .catch((error: Error) => toast.error(error.message))
              }
              onHistory={() => setHistory(item.row.id)}
              onShare={(itemData) =>
                setSharing({ id: item.row.id, data: itemData })
              }
              onDeletePasskey={(itemData, passkey) =>
                void write({
                  id: item.row.id,
                  version: item.row.version,
                  before: itemData,
                  data: {
                    ...itemData,
                    passkeys: passkeysOf(itemData).filter(
                      (other) => other.credentialId !== passkey.credentialId,
                    ),
                  },
                })
                  .then(() =>
                    toast.success(
                      `Deleted the passkey for ${passkey.rpId}. History keeps the old version.`,
                    ),
                  )
                  .catch((error: Error) => toast.error(error.message))
              }
            />
          ))}
        </ul>
      )}
      <SharesList vaultId={vault.id} names={names} />
      {sharing ? (
        <ShareDialog
          vaultId={vault.id}
          itemId={sharing.id}
          data={sharing.data}
          onClose={() => setSharing(null)}
        />
      ) : null}
      {editing ? (
        <ItemForm
          initial={editing.data}
          onClose={() => setEditing(null)}
          onSave={(next) =>
            write({
              id: editing.id,
              version: editing.version,
              before: editing.data,
              data: next,
            })
          }
        />
      ) : null}
      {importing ? (
        <ImportCodes
          items={items}
          save={write}
          onClose={() => setImporting(false)}
        />
      ) : null}
      {history ? (
        <ItemHistory
          vaultId={vault.id}
          itemId={history}
          open={open}
          onClose={() => setHistory(null)}
          onRestore={async (old) => {
            const current = items.find((item) => item.row.id === history)!;
            await write({
              id: history,
              version: current.row.version,
              before: current.data,
              data: old,
            });
            toast.success("Restored the old version");
          }}
        />
      ) : null}
    </div>
  );
}
