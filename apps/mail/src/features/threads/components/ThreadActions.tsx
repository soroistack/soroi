import type { LabelView, ThreadView } from "~/features/threads/server/service";
import type { ThreadChange } from "~/features/threads/thread-change";
import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, Inbox, Mail, MailOpen, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useBox } from "~/features/mailbox/components/use-box";
import { focusPage } from "~/features/shortcuts/bindings";
import { useKeys } from "~/features/shortcuts/use-keys";
import { ActionButton } from "~/features/threads/components/ActionButton";
import { LabelDialog } from "~/features/threads/components/LabelDialog";
import { useChangeThreads } from "~/features/threads/components/use-change-threads";
import { useTRPC } from "~/platform/trpc-client";

/** What a person does with threads, by key and by button: the picked ones in a list, or the open one. */
export function ThreadActions({
  threads,
  onMoved,
  onUnread,
  keysOnly = false,
}: {
  threads: ThreadView[];
  /** Runs before the threads leave, while the list still knows what comes next. */
  onMoved: (place: ThreadView["place"] | "gone", step: 1 | -1) => void;
  onUnread?: () => void;
  keysOnly?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const box = useBox();
  const { change } = useChangeThreads();
  const [labelling, setLabelling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteForever = useMutation(
    trpc.threads.deleteForever.mutationOptions({
      onMutate: () => onMoved("gone", 1),
      onSuccess: () => toast.success("Deleted."),
      onError: (error) => toast.error(error.message),
      onSettled: () => queryClient.invalidateQueries(trpc.threads.pathFilter()),
    }),
  );
  const some = threads.length > 0;
  const move = (place: ThreadView["place"], step: 1 | -1 = 1) => {
    if (threads.every((item) => item.place === place)) return;
    onMoved(place, step);
    change(box, threads, { place });
  };
  const apply = (next: ThreadChange) => {
    if (next.unread) onUnread?.();
    change(box, threads, next);
  };
  const anyUnread = threads.some((item) => item.unread > 0);
  const inTrash = some && threads.every((item) => item.place === "trash");
  const inInbox = threads.some((item) => item.place === "inbox");

  useKeys(
    some
      ? {
          archive: () => move("archive"),
          archiveBack: keysOnly ? undefined : () => move("archive", -1),
          toInbox: () => move("inbox"),
          trash: () => move("trash"),
          toggleUnread: () => apply({ unread: !anyUnread }),
          read: () => apply({ unread: false }),
          unread: () => apply({ unread: true }),
          label: () => setLabelling(true),
          deleteForever: inTrash ? () => setDeleting(true) : undefined,
        }
      : {},
  );

  const toggleLabel = (label: LabelView) => {
    const everywhere = threads.every((item) =>
      item.labels.some((own) => own.id === label.id),
    );
    apply(everywhere ? { removeLabels: [label] } : { addLabels: [label] });
  };

  return (
    <>
      {keysOnly ? null : (
        <div className="flex flex-wrap items-center">
          {inInbox ? (
            <ActionButton
              id="archive"
              icon={Archive}
              label="Archive"
              onClick={() => move("archive")}
            />
          ) : (
            <ActionButton
              id="toInbox"
              icon={Inbox}
              label="To inbox"
              onClick={() => move("inbox")}
            />
          )}
          {inTrash ? (
            <ActionButton
              id="deleteForever"
              icon={X}
              label="Delete for good"
              onClick={() => setDeleting(true)}
            />
          ) : (
            <ActionButton
              id="trash"
              icon={Trash2}
              label="Trash"
              onClick={() => move("trash")}
            />
          )}
          <ActionButton
            id="toggleUnread"
            icon={anyUnread ? MailOpen : Mail}
            label={anyUnread ? "Read" : "Unread"}
            onClick={() => apply({ unread: !anyUnread })}
          />
          <ActionButton
            id="label"
            icon={Tag}
            label="Label"
            onClick={() => setLabelling(true)}
          />
        </div>
      )}
      {labelling ? (
        <LabelDialog
          threads={threads}
          onPick={toggleLabel}
          onClose={() => setLabelling(false)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={
            threads.length > 1
              ? `Delete ${threads.length} conversations?`
              : "Delete this conversation?"
          }
          confirmLabel="Delete for good"
          onConfirm={() =>
            deleteForever.mutate({ box, ids: threads.map((item) => item.id) })
          }
          onClose={() => {
            setDeleting(false);
            requestAnimationFrame(focusPage);
          }}
        >
          It is gone from Soroi Mail for good. Your Gmail keeps its copy.
        </ConfirmDialog>
      ) : null}
    </>
  );
}
