import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useBox } from "~/features/mailbox/components/use-box";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

/** Starts a draft. An answer opens under its thread, anything else on a page of its own. */
export function useCreateDraft() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const box = useBox();
  const { timeZone } = useSession();
  const create = useMutation(
    trpc.drafts.create.mutationOptions({
      onSuccess: async ({ id }, input) => {
        void queryClient.invalidateQueries(trpc.drafts.pathFilter());
        void queryClient.invalidateQueries(trpc.threads.counts.pathFilter());
        if (!input.mode || input.mode === "forward")
          await navigate({
            to: "/mail/$box/drafts/$draftId",
            params: { box: String(input.box), draftId: id },
          });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return {
    isPending: create.isPending,
    start: (
      input: Omit<Parameters<typeof create.mutate>[0], "timeZone" | "box">,
      onStarted?: (id: string) => void,
    ) => {
      if (create.isPending) return;
      create.mutate(
        { ...input, box, timeZone },
        { onSuccess: ({ id }) => onStarted?.(id) },
      );
    },
  };
}
