import type { PulledVault } from "~/features/items/vault-types";
import type { Unlocked } from "~/features/keys/keys-store";
import type { OpenVault } from "~/features/keys/vault-keys";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { toast } from "sonner";
import { rotateVault } from "~/features/items/items-client";

export function RotateBanner({
  vault,
  open,
  unlocked,
  onDone,
}: {
  vault: PulledVault;
  open: OpenVault;
  unlocked: Unlocked;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="bg-raised rounded-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="text-sm">
        Someone lost access to this vault. Make a new vault key so they cannot
        open new changes. Then change the passwords they could see: the Access
        tab lists them.
      </p>
      {vault.canEdit ? (
        <Button
          variant="primary"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await rotateVault({
                vault,
                open,
                account: unlocked.keys,
                accountId: unlocked.accountId,
                memberIds: vault.memberIds,
              });
              toast.success("The vault has a new key");
              await onDone();
            } catch (error) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : "The key change failed.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Make new key
        </Button>
      ) : (
        <p className="text-fg-muted text-sm">
          A member who can edit makes the new key.
        </p>
      )}
    </div>
  );
}
