import type { DraftView } from "~/features/compose/server/service";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const PAUSE = 800;

/** The text of an open draft. It is saved a moment after the last key, and when the form closes. */
export function useDraftContent(draft: DraftView) {
  const trpc = useTRPC();
  const [content, setContent] = useState(draft.content);
  const save = useMutation(
    trpc.drafts.save.mutationOptions({
      onError: (error) => toast.error(`Not saved. ${error.message}`),
    }),
  );
  const waiting = useRef<{ timer: number; save: () => void } | null>(null);

  /** Runs or drops the save that still waits. */
  const settle = (run: boolean) => {
    const last = waiting.current;
    if (!last) return;
    window.clearTimeout(last.timer);
    waiting.current = null;
    if (run) last.save();
  };
  useEffect(() => () => settle(true), []);

  const change = (part: Partial<typeof content>) => {
    const next = { ...content, ...part };
    setContent(next);
    settle(false);
    const saveNext = () => save.mutate({ id: draft.id, content: next });
    waiting.current = {
      save: saveNext,
      timer: window.setTimeout(() => {
        waiting.current = null;
        saveNext();
      }, PAUSE),
    };
  };
  return {
    content,
    change,
    dropSave: () => settle(false),
    saving: save.isPending,
  };
}
