import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ALL_BOXES, boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function useCreateDraft() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const box = useBox();
  const { timeZone } = useSession();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const home =
    box === ALL_BOXES
      ? (boxes.find((item) => item.sends) ?? boxes[0]!).box
      : box;
  const create = useMutation(
    trpc.drafts.create.mutationOptions({
      onSuccess: async ({ id }, input) => {
        void queryClient.invalidateQueries(trpc.drafts.pathFilter());
        void queryClient.invalidateQueries(trpc.threads.counts.pathFilter());
        if (!input.mode || input.mode === "forward")
          await navigate({
            to: "/mail/$box/drafts/$draftId",
            params: { box: boxName(box), draftId: id },
          });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return {
    isPending: create.isPending,
    start: (
      input: Omit<Parameters<typeof create.mutate>[0], "timeZone" | "box"> & {
        box?: number;
      },
      onStarted?: (id: string) => void,
    ) => {
      if (create.isPending) return;
      create.mutate(
        { box: home, ...input, timeZone },
        { onSuccess: ({ id }) => onStarted?.(id) },
      );
    },
  };
}
