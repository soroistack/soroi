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
  const skip = useMutation(trpc.social.skip.mutationOptions(options));
  const markSent = useMutation(trpc.social.markSent.mutationOptions(options));
  const reopen = useMutation(trpc.social.reopen.mutationOptions(options));
  const busy = skip.isPending || markSent.isPending || reopen.isPending;
  return { skip, markSent, reopen, busy };
}
