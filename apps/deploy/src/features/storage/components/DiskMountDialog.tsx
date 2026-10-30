import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MountInstructions } from "~/features/volumes/components/MountInstructions";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { buttonVariants } from "~/ui/button-variants";
import { Dialog } from "~/ui/Dialog";
import { Spinner } from "~/ui/Spinner";

interface DiskMountDialogProps {
  volumeId: string | null;
  title: string;
  onClose: () => void;
}

// How to use a disk on its server. Opens after create and from each disk row.
export function DiskMountDialog({
  volumeId,
  title,
  onClose,
}: DiskMountDialogProps) {
  const trpc = useTRPC();
  // client-query: the disk the person picked, or one just created. The row's button
  // prefetches it on intent, so the dialog usually opens filled.
  const volume = useQuery({
    ...trpc.volumes.get.queryOptions({ id: volumeId ?? "" }),
    enabled: volumeId !== null,
  });

  return (
    <Dialog
      open={volumeId !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      title={title}
      description={
        volume.data?.server
          ? `Attached to ${volume.data.server.name}. Orbit mounts it under /mnt when the server supports it.`
          : "Attach it to a server in the same location to use it."
      }
    >
      {volume.isError ? (
        <Alert tone="danger">{volume.error.message}</Alert>
      ) : volume.data ? (
        <div className="flex flex-col gap-4">
          <MountInstructions volume={volume.data} />
          <Link
            to="/volumes/$volumeId"
            params={{ volumeId: volume.data.id }}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "self-start",
            })}
          >
            Resize, move or delete in the advanced view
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
