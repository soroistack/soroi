import type { RevealedCredentials } from "~/features/databases/database-types";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { useTRPC } from "~/platform/trpc-client";

// The newest one-time password waiting for this person, and the password once revealed.
// The revealed password lives only in this page's memory.
export function useCredentialReveal(databaseId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: pending } = useSuspenseQuery(
    trpc.databases.pendingReveals.queryOptions({ id: databaseId }),
  );
  const [revealed, setRevealed] = useState<RevealedCredentials | null>(null);
  const mutation = useMutation(
    trpc.databases.revealCredentials.mutationOptions({
      onSuccess: async (credentials) => {
        setRevealed(credentials);
        await queryClient.invalidateQueries({
          queryKey: trpc.databases.pendingReveals.queryKey({ id: databaseId }),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const next = pending[0] ?? null;
  useResumeAfterReauth<{ revealId: string }>(
    trpc.databases.revealCredentials.mutationKey(),
    mutation.mutate,
    (input) => input.revealId === next?.id,
  );

  return {
    pending: next,
    revealed,
    revealing: mutation.isPending,
    reveal: () => {
      if (next) mutation.mutate({ revealId: next.id });
    },
    dismiss: () => setRevealed(null),
  };
}

export type CredentialReveal = ReturnType<typeof useCredentialReveal>;
