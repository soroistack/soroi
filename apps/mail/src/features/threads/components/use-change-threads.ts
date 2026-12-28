import type { Folder, ThreadView } from "~/features/threads/server/service";
import type {
  ThreadChange,
  ThreadPages,
} from "~/features/threads/thread-change";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { changed, undoOf, withThreads } from "~/features/threads/thread-change";
import { rememberUndo, takeUndo } from "~/features/threads/undo-stack";
import { useTRPC } from "~/platform/trpc-client";

const PLACES = {
  inbox: "Moved to the inbox.",
  archive: "Archived.",
  trash: "Moved to the trash.",
};

const TOAST = "threads";

/** Changes threads on the page at once and on the server after that. Everything here can be undone. */
export function useChangeThreads() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const update = useMutation(
    trpc.threads.update.mutationOptions({
      // One after the other, so an undo never overtakes the change.
      scope: { id: "threads" },
      onError: (error) => toast.error(error.message),
      onSettled: () => {
        const mutationKey = trpc.threads.update.mutationKey();
        // The last one loads the lists again. An earlier one would bring back what the next one moves.
        if (queryClient.isMutating({ mutationKey }) > 1) return;
        return Promise.all([
          queryClient.invalidateQueries(trpc.threads.pathFilter()),
          queryClient.invalidateQueries(trpc.mailbox.list.pathFilter()),
        ]);
      },
    }),
  );

  const show = (box: number, before: ThreadView[], after: ThreadView[]) => {
    const lists = [
      ...queryClient.getQueryCache().findAll(trpc.threads.list.pathFilter()),
      ...queryClient.getQueryCache().findAll(trpc.threads.search.pathFilter()),
    ];
    for (const query of lists) {
      const { input } = query.queryKey[1] as {
        input: {
          box: number;
          folder?: Folder;
          labelId?: string;
          query?: string;
        };
      };
      if (input.box !== box || !query.state.data) continue;
      // An answer that is on its way does not know the change yet.
      void queryClient.cancelQueries({ queryKey: query.queryKey });
      queryClient.setQueryData<ThreadPages>(
        query.queryKey,
        (data) => data && withThreads(data, input, after),
      );
    }
    for (const thread of after)
      queryClient.setQueryData(
        trpc.threads.get.queryKey({ box, id: thread.id }),
        (data) => data && { ...data, thread },
      );
    const waiting = (threads: ThreadView[]) =>
      threads.filter((item) => item.place === "inbox" && item.unread > 0)
        .length;
    const more = waiting(after) - waiting(before);
    queryClient.setQueryData(
      trpc.threads.counts.queryKey({ box }),
      (counts) => counts && { ...counts, unread: counts.unread + more },
    );
    queryClient.setQueryData(trpc.mailbox.list.queryKey(), (boxes) =>
      boxes?.map((item) =>
        item.box === box ? { ...item, unread: item.unread + more } : item,
      ),
    );
  };

  const run = (box: number, threads: ThreadView[], change: ThreadChange) => {
    show(
      box,
      threads,
      threads.map((item) => changed(item, change)),
    );
    update.mutate({
      box,
      ids: threads.map((item) => item.id),
      place: change.place,
      unread: change.unread,
      addLabels: change.addLabels?.map((label) => label.id),
      removeLabels: change.removeLabels?.map((label) => label.id),
    });
  };

  const undo = () => {
    const last = takeUndo();
    if (!last) {
      toast("Nothing to undo.", { id: TOAST });
      return;
    }
    for (const step of last.steps) run(last.box, step.threads, step.change);
    toast("Undone.", { id: TOAST, action: undefined });
  };

  const change = (box: number, threads: ThreadView[], next: ThreadChange) => {
    const steps = undoOf(threads, next);
    if (steps.length === 0) return;
    rememberUndo({ box, steps });
    run(box, threads, next);
    if (next.place)
      toast(
        threads.length > 1
          ? `${threads.length} conversations. ${PLACES[next.place]}`
          : PLACES[next.place],
        { id: TOAST, action: { label: "Undo", onClick: undo } },
      );
  };

  /** Opening a mail marks it as read. That is not a step to undo. */
  const markRead = (box: number, thread: ThreadView) =>
    run(box, [thread], { unread: false });

  return { change, markRead, undo };
}
