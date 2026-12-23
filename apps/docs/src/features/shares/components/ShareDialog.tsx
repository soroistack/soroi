import { Button, Modal, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function ShareDialog({
  documentId,
  shareId,
  onClose,
}: {
  documentId: string;
  shareId: string | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const setShared = useMutation(
    trpc.documents.setShared.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(
          trpc.documents.get.queryKey({ documentId }),
          (old) =>
            old && { ...old, document: { ...old.document, shareId: next } },
        );
        queryClient.setQueryData(trpc.documents.list.queryKey(), (old) =>
          old
            ? {
                ...old,
                documents: old.documents.map((row) =>
                  row.id === documentId
                    ? { ...row, shared: next !== null }
                    : row,
                ),
              }
            : old,
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const url = shareId ? `${window.location.origin}/s/${shareId}` : null;

  return (
    <Modal title="Share this document" onClose={onClose}>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={
            setShared.isPending ? setShared.variables.shared : shareId !== null
          }
          disabled={setShared.isPending}
          onChange={(event) =>
            setShared.mutate({ documentId, shared: event.target.checked })
          }
          className="accent-accent mt-1 size-4"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Public link</span>
          <span className="text-fg-muted text-caption">
            Anyone with the link can read the document and its images. Turning
            it off kills the link for good.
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
