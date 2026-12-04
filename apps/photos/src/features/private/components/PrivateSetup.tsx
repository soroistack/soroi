import { useState } from "react";
import { Button, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PrivateCard } from "~/features/private/components/PrivateCard";
import { useTRPC } from "~/platform/trpc-client";

const MIN_LENGTH = 6;

export function PrivateSetup() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const create = useMutation(
    trpc.private.createPassword.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        await queryClient.prefetchQuery(trpc.private.items.queryOptions());
        await queryClient.invalidateQueries(trpc.private.status.queryFilter());
      },
    }),
  );
  const mismatch = repeat.length > 0 && repeat !== password;
  return (
    <PrivateCard
      title="Set up Private"
      description="Photos you move here leave your timeline, search, map, memories and albums. Private has no tab: open it from Go to (⌘K). Only this password opens it, and it cannot be reset yet."
      onSubmit={() => {
        if (password.length >= MIN_LENGTH && !mismatch)
          create.mutate({ password });
      }}
    >
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        autoFocus
        minLength={MIN_LENGTH}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <TextField
        label="Repeat the password"
        type="password"
        autoComplete="new-password"
        required
        value={repeat}
        onChange={(event) => setRepeat(event.target.value)}
        aria-invalid={mismatch}
      />
      {mismatch ? (
        <p className="text-danger text-sm">The passwords are not the same.</p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        disabled={
          create.isPending ||
          password.length < MIN_LENGTH ||
          repeat !== password
        }
      >
        Set password and open
      </Button>
    </PrivateCard>
  );
}
