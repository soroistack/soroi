import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function usePrivateActions() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => queryClient.invalidateQueries();
  const fail = (error: {
    message: string;
    data?: { code?: string } | null;
  }) => {
    if (error.data?.code === "PRECONDITION_FAILED")
      return toast.error(error.message, {
        action: {
          label: "Set up",
          onClick: () => void navigate({ to: "/private" }),
        },
      });
    if (error.data?.code === "FORBIDDEN") void refresh();
    toast.error(error.message);
  };
  const count = (n: number, one: string, many: string) =>
    n === 1 ? one : `${n} ${many}`;

  const moveIn = useMutation(
    trpc.private.moveIn.mutationOptions({
      onError: fail,
      onSuccess: async (n) => {
        await refresh();
        toast.success(count(n, "Moved to Private", "moved to Private"), {
          action: {
            label: "Open Private",
            onClick: () => void navigate({ to: "/private" }),
          },
        });
      },
    }),
  );
  const moveOut = useMutation(
    trpc.private.moveOut.mutationOptions({
      onError: fail,
      onSuccess: async (n) => {
        await refresh();
        toast.success(count(n, "Moved back to Photos", "moved back to Photos"));
      },
    }),
  );
  const remove = useMutation(
    trpc.private.delete.mutationOptions({
      onError: fail,
      onSuccess: async (n) => {
        await refresh();
        toast.success(count(n, "Deleted for good", "deleted for good"));
      },
    }),
  );

  return {
    moveIn: (ids: string[]) => moveIn.mutateAsync({ ids }),
    moveOut: (ids: string[]) => moveOut.mutateAsync({ ids }),
    deleteForever: (ids: string[]) => remove.mutateAsync({ ids }),
    busy: moveIn.isPending || moveOut.isPending || remove.isPending,
  };
}
