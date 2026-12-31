import type { QueryClient } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

/** What every change of people, requests and groups does afterwards: load the personal lists again, or say what failed. */
export function usePersonalChange() {
  const trpc = useTRPC();
  const queryClient: QueryClient = useQueryClient();
  return {
    refresh: () => queryClient.invalidateQueries(trpc.personal.pathFilter()),
    onError: (error: { message: string }) => toast.error(error.message),
  };
}
