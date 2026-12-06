import { Suspense, useState } from "react";
import { Button, Modal } from "@soroi/ui";
import { LockKeyhole } from "lucide-react";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { useUnlocked } from "~/features/keys/keys-store";

export function UnlockForNames() {
  const unlocked = useUnlocked();
  const [open, setOpen] = useState(false);
  if (unlocked) return null;
  return (
    <div className="bg-raised rounded-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="text-fg-muted flex items-center gap-2 text-sm">
        <LockKeyhole className="size-4" />
        End-to-end items show their names after you unlock.
      </p>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Unlock
      </Button>
      {open ? (
        <Modal title="Unlock to see names" onClose={() => setOpen(false)}>
          <Suspense fallback={null}>
            <VaultGate>{() => null}</VaultGate>
          </Suspense>
        </Modal>
      ) : null}
    </div>
  );
}
