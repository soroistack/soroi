import type { DocNode } from "~/features/pages/doc";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { putInList, putInSharedList } from "~/features/pages/page-cache";
import { afterCreate } from "~/features/pages/pending-creates";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

type Changes = { title?: string; doc?: DocNode };
export type SaveState = "idle" | "saved" | "saving" | "failed";

const DELAY_MS = 600;

// Saves title and doc changes 600 ms after the last edit. Saves run one at a time, in order,
// and a page that was just made waits for its create first.
export function useAutosave(pageId: string, guest: boolean) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef<Changes>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const changes = pending.current;
    if (changes.title === undefined && changes.doc === undefined) return;
    pending.current = {};
    queue.current = queue.current.then(() =>
      afterCreate(pageId)
        .then(() => trpcClient.pages.update.mutate({ pageId, ...changes }))
        .then(
          (saved) => {
            // A shared page belongs to another workspace, so it stays out of the guest's own list.
            if (guest) putInSharedList(queryClient, trpc, saved);
            else putInList(queryClient, trpc, saved);
            queryClient.setQueryData(
              trpc.pages.get.queryKey({ pageId }),
              (old) =>
                old && {
                  ...old,
                  page: { ...old.page, ...changes, updatedAt: saved.updatedAt },
                },
            );
            // Links may have changed, so other pages refetch their backlinks on the next visit.
            if (changes.doc) {
              void queryClient.invalidateQueries({
                queryKey: trpc.pages.get.pathKey(),
                predicate: (query) =>
                  (query.queryKey[1] as { input?: { pageId?: string } })?.input
                    ?.pageId !== pageId,
                refetchType: "none",
              });
            }
            if (!timer.current) setState("saved");
          },
          (error: Error) => {
            setState("failed");
            toast.error(`Not saved: ${error.message}`);
          },
        ),
    );
  }

  function save(changes: Changes) {
    pending.current = { ...pending.current, ...changes };
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, DELAY_MS);
  }

  // Leaving the page saves at once. Closing the tab with unsaved edits asks first.
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (timer.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      flush();
    };
    // flush reads refs only, so the first one stays valid.
  }, []);

  return { save, state };
}
