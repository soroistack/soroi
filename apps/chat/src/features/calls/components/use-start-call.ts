import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

// Starts a call and opens it in a new tab. The live update brings the card.
export function useStartCall(channelId: string) {
  const trpc = useSpaceApi();
  const queryClient = useQueryClient();
  const { mutateAsync, isPending } = useMutation(
    trpc.calls.start.mutationOptions(),
  );

  async function startCall(title = "", onError?: () => void) {
    // Browsers open a tab only during the click or key press, so it opens before the server answers.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { link } = await mutateAsync({ channelId, title });
      if (tab) tab.location.replace(link);
      else toast("The call is ready. Press Join on its card.");
      await queryClient.invalidateQueries(trpc.calls.open.pathFilter());
    } catch (error) {
      tab?.close();
      toast.error((error as Error).message);
      onError?.();
    }
  }

  return { startCall, starting: isPending };
}
