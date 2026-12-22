import type { listKeys } from "~/features/keys/server/service";
import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";

type KeyItem = Awaited<ReturnType<typeof listKeys>>[number];

export function KeyRow({ item }: { item: KeyItem }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const moment = useMoment();
  const isAdmin = useIsAdmin();
  const revoke = useMutation(
    trpc.keys.revoke.mutationOptions({
      onSuccess: () => toast.success("The key no longer works."),
      onError: (error) => toast.error(error.message),
      onSettled: () => queryClient.invalidateQueries(trpc.keys.pathFilter()),
    }),
  );
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-sm font-medium">
          {item.name}
          <code className="text-fg-subtle ml-2 font-mono text-xs font-normal">
            {item.start}...
          </code>
        </p>
        <p className="text-caption text-fg-muted">
          {item.access === "full" ? "Sends and reads" : "Only sends"},{" "}
          {item.lastUsedAt
            ? `last used ${moment(item.lastUsedAt)}`
            : "not used yet"}
        </p>
      </div>
      {isAdmin ? (
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Revoke and cancel its waiting e-mails"
          loading={revoke.isPending}
          onConfirm={() => revoke.mutate({ id: item.id })}
        >
          Revoke
        </ConfirmButton>
      ) : null}
    </li>
  );
}
