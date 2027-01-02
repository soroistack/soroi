import type { DraftView } from "~/features/compose/server/service";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const PAUSE = 800;

export function useDraftContent(
  draft: DraftView,
  onChange?: (content: DraftView["content"]) => void,
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [content, setContent] = useState(draft.content);
  const [from, setFrom] = useState(draft.from);
  const save = useMutation(
    trpc.drafts.save.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.drafts.pathFilter()),
      onError: (error) => toast.error(`Not saved. ${error.message}`),
    }),
  );
  const waiting = useRef<{ timer: number; save: () => void } | null>(null);

  const settle = (run: boolean) => {
    const last = waiting.current;
    if (!last) return;
    window.clearTimeout(last.timer);
    waiting.current = null;
    if (run) last.save();
  };
  useEffect(() => () => settle(true), []);

  const keep = (next: typeof content, sender: number) => {
    settle(false);
    const saveNext = () =>
      save.mutate({
        box: draft.box,
        id: draft.id,
        content: next,
        from: sender,
      });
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
    from,
    change: (part: Partial<typeof content>) => {
      const next = { ...content, ...part };
      setContent(next);
      onChange?.(next);
      keep(next, from);
    },
    changeFrom: (sender: number) => {
      setFrom(sender);
      keep(content, sender);
    },
    dropSave: () => settle(false),
    saving: save.isPending,
  };
}
