import { Button, Modal, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function ShareDialog({
  workbookId,
  shareId,
  onClose,
}: {
  workbookId: string;
  shareId: string | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const setShared = useMutation(
    trpc.workbooks.setShared.mutationOptions({
      // A poll that is on the way would bring back the old link state.
      onMutate: () =>
        queryClient.cancelQueries({
          queryKey: trpc.workbooks.get.queryKey({ workbookId }),
        }),
      onSuccess: (next) => {
        queryClient.setQueryData(
          trpc.workbooks.get.queryKey({ workbookId }),
          (old) => old && { ...old, shareId: next },
        );
        queryClient.setQueryData(trpc.workbooks.list.queryKey(), (old) =>
          old?.map((row) =>
            row.id === workbookId ? { ...row, shared: next !== null } : row,
          ),
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const url = shareId ? `${window.location.origin}/v/${shareId}` : null;

  return (
    <Modal title="Share this sheet" onClose={onClose}>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={
            setShared.isPending ? setShared.variables.shared : shareId !== null
          }
          disabled={setShared.isPending}
          onChange={(event) =>
            setShared.mutate({ workbookId, shared: event.target.checked })
          }
          className="accent-accent mt-1 size-4"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Public link</span>
          <span className="text-fg-muted text-caption">
            Anyone with the link can see every tab of the sheet, but not change
            it. Turning it off kills the link for good.
          </span>
        </span>
      </label>
      {url ? (
        <div className="flex gap-2">
          <input
            readOnly
            value={url}
            aria-label="Public link"
            onFocus={(event) => event.target.select()}
            className={`${inputClasses} h-10 font-mono`}
          />
          <Button
            onClick={() =>
              navigator.clipboard.writeText(url).then(
                () => toast.success("Link copied"),
                () => toast.error("Could not copy."),
              )
            }
          >
            <Copy />
            Copy
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}
