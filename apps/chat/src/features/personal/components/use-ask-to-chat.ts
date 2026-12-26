import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

/** Asks the owner of an e-mail address to chat. The answer is the same for every address. */
export function useAskToChat(onDone: () => void) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { refresh, onError } = usePersonalChange();
  return useMutation(
    trpc.personal.requests.send.mutationOptions({
      onSuccess: async ({ channelId }) => {
        onDone();
        await refresh();
        if (channelId)
          await navigate({ to: "/personal/$channelId", params: { channelId } });
        else toast.success("Request saved. The chat opens when they accept.");
      },
      onError,
    }),
  );
}
