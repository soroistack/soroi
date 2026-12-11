import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// Payment details show on the details page and in every group the person is in.
export function usePaymentsRefresh() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.payments.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.entries.group.pathKey() }),
    ]);
}
