import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { inputClasses } from "~/ui/input-classes";
import { Modal } from "~/ui/Modal";

export function ShareDialog({
  pageId,
  shareId,
  onClose,
}: {
  pageId: string;
  shareId: string | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const setShared = useMutation(
    trpc.pages.setShared.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(
          trpc.pages.get.queryKey({ pageId }),
          (old) => old && { ...old, page: { ...old.page, shareId: next } },
        );
        queryClient.setQueryData(trpc.pages.list.queryKey(), (old) =>
          old
            ? {
                ...old,
                pages: old.pages.map((row) =>
                  row.id === pageId ? { ...row, shared: next !== null } : row,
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
    <Modal title="Share this page" onClose={onClose}>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={
            setShared.isPending ? setShared.variables.shared : shareId !== null
          }
          disabled={setShared.isPending}
          onChange={(event) =>
            setShared.mutate({ pageId, shared: event.target.checked })
          }
          className="accent-accent mt-1 size-4"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Public link</span>
          <span className="text-fg-muted text-caption">
            Anyone with the link can read the page and its images. Links to
            pages that are not shared show no title. Turning it off kills the
            link for good.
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
