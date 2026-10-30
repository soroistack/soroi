import type { StorageBoxDetailData } from "~/features/storage-boxes/storage-box-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";

type PendingReveal = StorageBoxDetailData["pendingReveals"][number];

// A generated password waits here until its owner reveals it. Orbit deletes it on reveal.
export function PasswordReveal({ pending }: { pending: PendingReveal }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [revealed, setRevealed] = useState<{
    username: string | null;
    password: string;
  } | null>(null);
  const reveal = useMutation(
    trpc.storageBoxes.revealPassword.mutationOptions({
      onSuccess: setRevealed,
      onError: (error) => toast.error(error.message),
    }),
  );

  async function done() {
    setRevealed(null);
    await queryClient.invalidateQueries({
      queryKey: trpc.storageBoxes.pathKey(),
    });
  }

  return (
    <div
      role="status"
      className="border-plasma/40 bg-plasma/8 rounded-panel flex flex-col gap-3 border px-4 py-3 sm:px-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <KeyRound className="text-plasma size-4" aria-hidden />
        <p className="text-fg text-sm">
          New password for{" "}
          <span className="font-mono">
            {pending.username ?? "the storage box"}
          </span>
          . Orbit shows it once. Save it in your password manager.
        </p>
        {revealed ? null : (
          <Button
            variant="secondary"
            size="sm"
            className="ml-auto"
            loading={reveal.isPending}
            onClick={() => reveal.mutate({ secretId: pending.id })}
          >
            <Eye />
            Show password
          </Button>
        )}
      </div>
      {revealed ? (
        <div className="flex flex-wrap items-center gap-3">
          <code className="bg-raised rounded-control px-3 py-2 font-mono text-sm break-all">
            {revealed.password}
          </code>
          <CopyButton value={revealed.password} label="password" />
          <Button
            variant="primary"
            size="sm"
            className="ml-auto"
            onClick={() => void done()}
          >
            I saved it
          </Button>
        </div>
      ) : null}
    </div>
  );
}
