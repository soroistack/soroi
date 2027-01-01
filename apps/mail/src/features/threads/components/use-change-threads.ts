import type {
  Folder,
  LabelView,
  ThreadView,
} from "~/features/threads/server/service";
import type {
  ThreadChange,
  ThreadPages,
} from "~/features/threads/thread-change";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ALL_BOXES } from "~/features/mailbox/box-name";
import {
  byBox,
  changed,
  undoOf,
  withThreads,
} from "~/features/threads/thread-change";
import { rememberUndo, takeUndo } from "~/features/threads/undo-stack";
import { useTRPC } from "~/platform/trpc-client";

const PLACES = {
  inbox: "Moved to the inbox.",
  archive: "Archived.",
  spam: "Moved to spam. New mail from this sender goes there too.",
  trash: "Moved to the trash.",
};

const TOAST = "threads";

export function useChangeThreads() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const update = useMutation(
    trpc.threads.update.mutationOptions({
      scope: { id: "threads" },
      onError: (error) => toast.error(error.message),
      onSettled: () => {
        const mutationKey = trpc.threads.update.mutationKey();
        if (queryClient.isMutating({ mutationKey }) > 1) return;
        return Promise.all([
          queryClient.invalidateQueries(trpc.threads.pathFilter()),
          queryClient.invalidateQueries(trpc.mailbox.list.pathFilter()),
        ]);
      },
    }),
  );

  const show = (before: ThreadView[], after: ThreadView[]) => {
    const inView = (box: number, threads: ThreadView[]) =>
      box === ALL_BOXES ? threads : threads.filter((item) => item.box === box);
    const lists = [
      ...queryClient.getQueryCache().findAll(trpc.threads.list.pathFilter()),
      ...queryClient.getQueryCache().findAll(trpc.threads.search.pathFilter()),
    ];
    for (const query of lists) {
      const { input } = query.queryKey[1] as {
        input: {
          box: number;
          folder?: Folder;
          label?: string;
          query?: string;
        };
      };
      const own = inView(input.box, after);
      if (own.length === 0 || !query.state.data) continue;
      void queryClient.cancelQueries({ queryKey: query.queryKey });
      queryClient.setQueryData<ThreadPages>(
        query.queryKey,
        (data) => data && withThreads(data, input, own),
      );
    }
    for (const thread of after)
      for (const box of [ALL_BOXES, thread.box])
        queryClient.setQueryData(
          trpc.threads.get.queryKey({ box, id: thread.id }),
          (data) => data && { ...data, thread },
        );
    const waiting = (box: number, threads: ThreadView[]) =>
      inView(box, threads).filter(
        (item) => item.place === "inbox" && item.unread > 0,
      ).length;
    const more = (box: number) => waiting(box, after) - waiting(box, before);
    for (const box of [ALL_BOXES, ...byBox(after).map((part) => part.box)])
      queryClient.setQueryData(
        trpc.threads.counts.queryKey({ box }),
        (counts) => counts && { ...counts, unread: counts.unread + more(box) },
      );
    queryClient.setQueryData(trpc.mailbox.list.queryKey(), (boxes) =>
      boxes?.map((item) => ({ ...item, unread: item.unread + more(item.box) })),
    );
  };

  const run = (threads: ThreadView[], change: ThreadChange) => {
    show(
      threads,
      threads.map((item) => changed(item, change)),
    );
    for (const part of byBox(threads)) {
      const idsOf = (labels?: LabelView[]) =>
        labels
          ?.filter((label) => label.box === part.box)
          .map((label) => label.id);
      update.mutate({
        box: part.box,
        ids: part.threads.map((item) => item.id),
        place: change.place,
        unread: change.unread,
        addLabels: idsOf(change.addLabels),
        removeLabels: idsOf(change.removeLabels),
      });
    }
  };

  const undo = () => {
    const last = takeUndo();
    if (!last) {
      toast("Nothing to undo.", { id: TOAST });
      return;
    }
    for (const step of last.steps) run(step.threads, step.change);
    toast("Undone.", { id: TOAST, action: undefined });
  };

  const change = (threads: ThreadView[], next: ThreadChange) => {
    const steps = undoOf(threads, next);
    if (steps.length === 0) return;
    rememberUndo({ steps });
    run(threads, next);
    if (next.place)
      toast(
        threads.length > 1
          ? `${threads.length} conversations. ${PLACES[next.place]}`
          : PLACES[next.place],
        { id: TOAST, action: { label: "Undo", onClick: undo } },
      );
  };

  const markRead = (thread: ThreadView) => run([thread], { unread: false });

  return { change, markRead, undo };
}
