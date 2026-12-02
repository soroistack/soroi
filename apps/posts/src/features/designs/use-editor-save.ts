import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import { useEffect, useRef, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { copyInputSchema } from "~/features/copies/copy";
import {
  keepaliveClient,
  useTRPC,
  useTRPCClient,
} from "~/platform/trpc-client";

const DELAY_MS = 500;

interface Pending {
  spec?: DesignSpec;
  copy?: { copyId: string; value: CopyInput };
}

// Saves the editor's changes shortly after the last one, so a drag or a slider is one request and
// one undo step. The undo history lives on the server, so it is still there after you leave.
// Saves, undo and redo go out one at a time, in order: an undo never overtakes the edit before it.
export function useEditorSave(postId: string, designId: string) {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const historyKey = trpc.posts.designHistory.queryKey({ postId, designId });
  const { data: history } = useSuspenseQuery(
    trpc.posts.designHistory.queryOptions({ postId, designId }),
  );
  const [busy, setBusy] = useState(0);
  const pending = useRef<Pending>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  function setHistory(state: { canUndo: boolean; canRedo: boolean }) {
    queryClient.setQueryData(historyKey, {
      canUndo: state.canUndo,
      canRedo: state.canRedo,
    });
  }

  function run<T>(task: () => Promise<T>) {
    setBusy((count) => count + 1);
    const next = queue.current
      .then(task)
      .catch((error: Error) => {
        toast.error(error.message);
        return null;
      })
      .finally(() => {
        setBusy((count) => count - 1);
        void queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        });
      });
    queue.current = next;
    return next;
  }

  // `closing` sends with keepalive, so the save survives the tab closing.
  function flush(closing = false) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const change = pending.current;
    pending.current = {};
    if (!change.spec && !change.copy) return;
    const sender = closing ? keepaliveClient : client;
    void run(async () => {
      setHistory(
        await sender.posts.editDesign.mutate({ postId, designId, ...change }),
      );
    });
  }

  function schedule(change: Pending) {
    pending.current = { ...pending.current, ...change };
    setHistory({ canUndo: true, canRedo: false });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(), DELAY_MS);
  }

  // Leaving the editor or the tab sends what is still waiting.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const onPageHide = () => flushRef.current(true);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushRef.current(true);
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      flushRef.current();
    };
  }, []);

  function step(from: "undo" | "redo") {
    flush();
    return run(async () => {
      const input = { postId, designId };
      const result =
        from === "undo"
          ? await client.posts.undoDesign.mutate(input)
          : await client.posts.redoDesign.mutate(input);
      setHistory(result);
      return result;
    });
  }

  return {
    saveSpec: (spec: DesignSpec) => schedule({ spec }),
    // Half-typed text can be invalid, e.g. an empty headline. It saves once it is valid again.
    saveCopy: (copyId: string, value: CopyInput) => {
      const parsed = copyInputSchema.safeParse(value);
      if (parsed.success) schedule({ copy: { copyId, value: parsed.data } });
    },
    undo: () => step("undo"),
    redo: () => step("redo"),
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    saving: busy > 0,
  };
}
