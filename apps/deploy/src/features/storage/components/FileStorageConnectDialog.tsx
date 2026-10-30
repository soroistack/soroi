import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ConnectionDetails } from "~/features/storage-boxes/components/ConnectionDetails";
import { PasswordReveal } from "~/features/storage-boxes/components/PasswordReveal";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { buttonVariants } from "~/ui/button-variants";
import { Dialog } from "~/ui/Dialog";
import { Spinner } from "~/ui/Spinner";

interface FileStorageConnectDialogProps {
  storageBoxId: string | null;
  onClose: () => void;
}

// Connection details and, right after create, the one-time password.
export function FileStorageConnectDialog({
  storageBoxId,
  onClose,
}: FileStorageConnectDialogProps) {
  const trpc = useTRPC();
  // client-query: the box the person picked, or one just created. The row's button
  // prefetches it on intent, so the dialog usually opens filled.
  const box = useQuery({
    ...trpc.storageBoxes.get.queryOptions({ storageBoxId: storageBoxId ?? "" }),
    enabled: storageBoxId !== null,
  });

  return (
    <Dialog
      open={storageBoxId !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      title={box.data ? `Connect to ${box.data.name}` : "Connect"}
      description="Copy files over SFTP or rsync. Backup tools such as Borg and restic work too."
    >
      {box.isError ? (
        <Alert tone="danger">{box.error.message}</Alert>
      ) : box.data ? (
        <div className="flex flex-col gap-4">
          {box.data.pendingReveals.map((pending) => (
            <PasswordReveal key={pending.id} pending={pending} />
          ))}
          <ConnectionDetails box={box.data} />
          <Link
            to="/storage-boxes/$storageBoxId"
            params={{ storageBoxId: box.data.id }}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "self-start",
            })}
          >
            Snapshots, sub-accounts and more in the advanced view
          </Link>
        </div>
      ) : (
        <p className="text-fg-muted flex items-center gap-2 text-sm">
          <Spinner /> Loading
        </p>
      )}
    </Dialog>
  );
}
