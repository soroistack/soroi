import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { useTRPC } from "~/platform/trpc-client";

// The app's database section, and its one-time password once revealed.
// The revealed password lives only in this page's memory.
export function useAppDatabase(appId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    trpc.appDatabases.forApp.queryOptions({ appId }),
  );
  const [revealed, setRevealed] = useState<{
    role: string;
    password: string;
    localUrl: string;
  } | null>(null);
  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.appDatabases.forApp.queryKey({ appId }),
    });
  const mutation = useMutation(
    trpc.appDatabases.reveal.mutationOptions({
      onSuccess: async (credentials) => {
        setRevealed(credentials);
        await invalidate();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const pending = data.pendingReveals[0] ?? null;
  useResumeAfterReauth<{ revealId: string }>(
    trpc.appDatabases.reveal.mutationKey(),
    mutation.mutate,
    (input) => input.revealId === pending?.id,
  );
  return {
    data,
    pending,
    revealed,
    revealing: mutation.isPending,
    reveal: () => {
      if (pending) mutation.mutate({ revealId: pending.id });
    },
    dismiss: () => setRevealed(null),
    invalidate,
  };
}

export type AppDatabaseState = ReturnType<typeof useAppDatabase>;
