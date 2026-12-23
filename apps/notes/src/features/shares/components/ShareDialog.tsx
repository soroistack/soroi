import { Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyField } from "~/features/access/components/CopyField";
import { PeopleSection } from "~/features/access/components/PeopleSection";
import { useTRPC } from "~/platform/trpc-client";

// A guest of a shared page sees the people only. The secret link stays with the workspace.
export function ShareDialog({
  pageId,
  shareId,
  guest,
  sharedBy,
  onClose,
}: {
  pageId: string;
  shareId: string | null;
  guest: boolean;
  sharedBy: string | null;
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
    <Modal
      title={guest ? "Who has access" : "Share this page"}
      onClose={onClose}
    >
      <PeopleSection pageId={pageId} guest={guest} sharedBy={sharedBy} />
      {guest ? null : (
        <section className="bg-raised/60 rounded-control flex flex-col gap-3 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={
                setShared.isPending
                  ? setShared.variables.shared
                  : shareId !== null
              }
              disabled={setShared.isPending}
              onChange={(event) =>
                setShared.mutate({ pageId, shared: event.target.checked })
              }
              className="accent-accent mt-1 size-4"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Secret link</span>
              <span className="text-fg-muted text-caption">
                Only people who know this exact link can read the page and its
                images. No list or search shows it. Links to pages that are not
                shared show no title. Turning it off kills the link for good.
              </span>
            </span>
          </label>
          {url ? <CopyField value={url} label="Secret link" /> : null}
        </section>
      )}
    </Modal>
  );
}
