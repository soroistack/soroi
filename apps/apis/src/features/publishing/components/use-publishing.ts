import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

/** What goes out on the public page of a project, and the changes an owner can make to it. */
export function usePublishing(id: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: state } = useSuspenseQuery(
    trpc.publishing.state.queryOptions({ id }),
  );
  const refresh = {
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries(
          trpc.publishing.state.queryFilter({ id }),
        ),
        queryClient.invalidateQueries(trpc.projects.pathFilter()),
        queryClient.invalidateQueries(trpc.public.pathFilter()),
      ]),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  return {
    state,
    choose: useMutation(trpc.publishing.choose.mutationOptions(refresh)),
    chooseServer: useMutation(
      trpc.publishing.chooseServer.mutationOptions(refresh),
    ),
    setAddress: useMutation(
      trpc.publishing.setAddress.mutationOptions(refresh),
    ),
    publish: useMutation(trpc.publishing.publish.mutationOptions(refresh)),
    unpublish: useMutation(trpc.publishing.unpublish.mutationOptions(refresh)),
  };
}
