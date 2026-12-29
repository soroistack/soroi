import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function useItemActions() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = {
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (error: { message: string }) => {
      toast.error(error.message);
      void queryClient.invalidateQueries();
    },
  };
  const approve = useMutation(trpc.social.approve.mutationOptions(options));
  const skip = useMutation(trpc.social.skip.mutationOptions(options));
  const markSent = useMutation(trpc.social.markSent.mutationOptions(options));
  const reopen = useMutation(trpc.social.reopen.mutationOptions(options));
  const busy =
    approve.isPending ||
    skip.isPending ||
    markSent.isPending ||
    reopen.isPending;
  return { approve, skip, markSent, reopen, busy };
}
