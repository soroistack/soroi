import { useState } from "react";
import { Button, Modal } from "@soroi/ui";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { migrateVault } from "~/features/items/items-client";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { useTRPC } from "~/platform/trpc-client";

export function MoveToE2eBanner({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: people } = useSuspenseQuery(
    trpc.access.people.queryOptions({ projectId }),
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <div className="bg-raised rounded-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="flex items-center gap-2 text-sm">
        <ShieldCheck className="text-accent size-4 shrink-0" />
        The server can still read this project. Move it to end-to-end encryption
        so only members can.
      </p>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Move to end-to-end
      </Button>
      {open ? (
        <Modal
          title="Move to end-to-end encryption"
          onClose={() => setOpen(false)}
        >
          <VaultGate>
            {(unlocked) => (
              <div className="flex flex-col gap-4">
                <p className="text-fg-muted text-sm">
                  The server opens each secret one last time, your browser
                  encrypts it with a new project key, and the server deletes its
                  copy. Members who have no vault keys yet get the project key
                  when they make theirs.
                </p>
                <Button
                  variant="primary"
                  loading={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await migrateVault({
                        vaultId: projectId,
                        account: unlocked.keys,
                        accountId: unlocked.accountId,
                        memberIds: people.active.map((row) => row.userId),
                      });
                      toast.success("The project is end-to-end encrypted");
                      setOpen(false);
                      await queryClient.invalidateQueries();
                    } catch (error) {
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "The move failed.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Move {people.project.name}
                </Button>
              </div>
            )}
          </VaultGate>
        </Modal>
      ) : null}
    </div>
  );
}
