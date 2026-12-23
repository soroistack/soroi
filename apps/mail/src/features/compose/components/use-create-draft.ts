import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

/** Starts a draft. An answer opens under its thread, anything else on a page of its own. */
export function useCreateDraft() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { timeZone } = useSession();
  const create = useMutation(
    trpc.drafts.create.mutationOptions({
      onSuccess: async ({ id }, input) => {
        await Promise.all([
          queryClient.invalidateQueries(trpc.drafts.pathFilter()),
          queryClient.invalidateQueries(trpc.threads.counts.pathFilter()),
        ]);
        if (!input.mode || input.mode === "forward")
          await navigate({
            to: "/mail/drafts/$draftId",
            params: { draftId: id },
          });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return {
    isPending: create.isPending,
    mutate: (input: Omit<Parameters<typeof create.mutate>[0], "timeZone">) =>
      create.mutate({ ...input, timeZone }),
  };
}
