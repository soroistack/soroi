import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// The changes a member makes on a campaign page. They run at once, then every view reloads.
export function useCampaignChange() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = {
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  return {
    setBudget: useMutation(trpc.campaigns.setBudget.mutationOptions(options)),
    setStatus: useMutation(trpc.campaigns.setStatus.mutationOptions(options)),
    createAd: useMutation(trpc.campaigns.createAd.mutationOptions(options)),
  };
}
