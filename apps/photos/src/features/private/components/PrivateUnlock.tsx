import { useState } from "react";
import { Button, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PrivateCard } from "~/features/private/components/PrivateCard";
import { useTRPC } from "~/platform/trpc-client";

export function PrivateUnlock() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const unlock = useMutation(
    trpc.private.unlock.mutationOptions({
      onError: () => setPassword(""),
      onSuccess: async () => {
        await queryClient.prefetchQuery(trpc.private.items.queryOptions());
        await queryClient.invalidateQueries(trpc.private.status.queryFilter());
      },
    }),
  );
  return (
    <PrivateCard
      title="Private is locked"
      description="Enter your Private password. It locks again when you leave this page, or after 10 minutes."
      onSubmit={() => password && unlock.mutate({ password })}
    >
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        aria-invalid={unlock.isError}
      />
      {unlock.isError ? (
        <p className="text-danger text-sm">{unlock.error.message}</p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        disabled={unlock.isPending || !password}
      >
        Open
      </Button>
    </PrivateCard>
  );
}
