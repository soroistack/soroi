import type { CampaignView } from "~/features/campaigns/server/service";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

type Lines = Pick<CampaignView, "subject" | "previewText">;
type Change = Partial<Lines> & { texts?: Record<string, string> };

const merge = (earlier: Change | null, later: Change | null): Change => ({
  ...earlier,
  ...later,
  ...(earlier?.texts || later?.texts
    ? { texts: { ...earlier?.texts, ...later?.texts } }
    : {}),
});

const WAIT_MS = 600;

export function useMailDraft(campaign: CampaignView) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<Lines>(campaign);
  const [shown, setShown] = useState(campaign);
  const [state, setState] = useState<
    "untouched" | "saving" | "saved" | "failed"
  >("untouched");
  const revision = useRef(campaign.revision);
  const unsaved = useRef<Change | null>(null);
  const isSaving = useRef(false);
  const running = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useMutation(
    trpc.campaigns.save.mutationOptions({
      onError: async (error) => {
        if (error.data?.code !== "CONFLICT") {
          toast.error(error.message);
          return;
        }
        show(
          await queryClient.fetchQuery({
            ...trpc.campaigns.get.queryOptions({ id: campaign.id }),
            staleTime: 0,
          }),
        );
        toast("Your agent changed this mail. Your last words are not in it.");
      },
    }),
  );

  function show(next: CampaignView) {
    revision.current = next.revision;
    unsaved.current = null;
    setLines(next);
    setShown(next);
    setState("untouched");
  }

  const showNewer = useEffectEvent(() => {
    if (
      campaign.revision > revision.current &&
      !unsaved.current &&
      !isSaving.current
    )
      show(campaign);
  });
  useEffect(() => showNewer(), [campaign.revision]);

  async function saveNow() {
    const change = unsaved.current;
    if (!change) return;
    const before = revision.current;
    unsaved.current = null;
    isSaving.current = true;
    try {
      const saved = await save.mutateAsync({
        id: campaign.id,
        revision: revision.current,
        ...change,
      });
      revision.current = saved.revision;
      const { texts: _texts, ...changedLines } = change;
      queryClient.setQueryData(
        trpc.campaigns.get.queryKey({ id: campaign.id }),
        (old) => old && { ...old, ...changedLines, ...saved },
      );
      void queryClient.invalidateQueries(trpc.campaigns.list.pathFilter());
      if (!unsaved.current) setState("saved");
    } catch (error) {
      if (revision.current === before) {
        unsaved.current = merge(change, unsaved.current);
        setState("failed");
      }
      throw error;
    } finally {
      isSaving.current = false;
    }
  }

  async function flush() {
    clearTimeout(timer.current);
    running.current = running.current.catch(() => {}).then(saveNow);
    try {
      await running.current;
      return revision.current;
    } catch {
      return null;
    }
  }

  function change(next: Change) {
    const { texts: _texts, ...changedLines } = next;
    unsaved.current = merge(unsaved.current, next);
    setLines((old) => ({ ...old, ...changedLines }));
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), WAIT_MS);
  }

  return { lines, shown, state, change, flush };
}
