import type { CampaignView } from "~/features/campaigns/server/service";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

type Draft = Pick<CampaignView, "subject" | "previewText" | "parts" | "tags">;

const WAIT_MS = 600;

/** The draft in the editor. It saves itself. Call `flush` before the server must have the newest text. */
export function useDraft(campaign: CampaignView) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>({
    subject: campaign.subject,
    previewText: campaign.previewText,
    parts: campaign.parts,
    tags: campaign.tags,
  });
  const [saved, setSaved] = useState(true);
  const unsaved = useRef<Draft | null>(null);
  const running = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useMutation(trpc.campaigns.save.mutationOptions());

  // One save at a time, so an older text never lands after a newer one.
  function flush() {
    clearTimeout(timer.current);
    running.current = running.current
      .catch(() => {})
      .then(async () => {
        const content = unsaved.current;
        if (!content) return;
        unsaved.current = null;
        try {
          await save.mutateAsync({ id: campaign.id, ...content });
        } catch (error) {
          unsaved.current ??= content;
          throw error;
        }
        queryClient.setQueryData(
          trpc.campaigns.get.queryKey({ id: campaign.id }),
          (old) => old && { ...old, ...content },
        );
        void queryClient.invalidateQueries(trpc.campaigns.list.pathFilter());
        if (!unsaved.current) setSaved(true);
      });
    return running.current;
  }

  function change(patch: Partial<Draft>) {
    const next = { ...draft, ...unsaved.current, ...patch };
    unsaved.current = next;
    setDraft(next);
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush().catch((error: Error) =>
        toast.error(`Not saved. ${error.message}`),
      );
    }, WAIT_MS);
  }

  return { draft, change, flush, saved };
}
