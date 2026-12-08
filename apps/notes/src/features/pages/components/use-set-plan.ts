import type { PagePlan } from "~/features/pages/plan";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { putInList } from "~/features/pages/page-cache";
import { afterCreate } from "~/features/pages/pending-creates";
import { useTRPC } from "~/platform/trpc-client";

// Saves a page's date and task state at once and puts the tidied plan in the page and list caches.
export function useSetPlan(pageId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.pages.setPlan.mutationOptions({
      onSuccess: (plan) => {
        queryClient.setQueryData(
          trpc.pages.get.queryKey({ pageId }),
          (old) => old && { ...old, page: { ...old.page, plan } },
        );
        putInList(queryClient, trpc, { id: pageId, plan });
      },
      onError: (error) => toast.error(`Not saved: ${error.message}`),
    }),
  );
  return {
    save: (plan: PagePlan | null) =>
      afterCreate(pageId).then(() => mutation.mutateAsync({ pageId, plan })),
    pending: mutation.isPending,
  };
}
