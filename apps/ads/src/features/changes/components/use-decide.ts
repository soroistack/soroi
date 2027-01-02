import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Approve or reject a proposal. Everything that shows campaigns or changes reloads after.
export function useDecide() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = {
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (error: { message: string }) => {
      toast.error(error.message);
      void queryClient.invalidateQueries();
    },
  };
  const approve = useMutation(trpc.changes.approve.mutationOptions(options));
  const reject = useMutation(trpc.changes.reject.mutationOptions(options));
  return { approve, reject };
}
