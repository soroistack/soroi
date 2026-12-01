import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { copyInputSchema } from "~/features/copies/copy";
import { useTRPC } from "~/platform/trpc-client";

const DELAY_MS = 500;

// Saves the editor's changes shortly after the last one, so a drag or a slider is one request.
export function useEditorSave(postId: string, designId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const designTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.posts.get.queryKey({ postId }),
    });
  const design = useMutation(
    trpc.posts.updateDesign.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const copy = useMutation(
    trpc.posts.updateCopy.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  function saveSpec(spec: DesignSpec) {
    if (designTimer.current) clearTimeout(designTimer.current);
    designTimer.current = setTimeout(
      () => design.mutate({ postId, designId, spec }),
      DELAY_MS,
    );
  }

  // Half-typed text can be invalid, e.g. an empty headline. It saves once it is valid again.
  function saveCopy(copyId: string, next: CopyInput) {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    const parsed = copyInputSchema.safeParse(next);
    if (!parsed.success) return;
    copyTimer.current = setTimeout(
      () => copy.mutate({ postId, copyId, copy: parsed.data }),
      DELAY_MS,
    );
  }

  return {
    saveSpec,
    saveCopy,
    saving: design.isPending || copy.isPending,
  };
}
