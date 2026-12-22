import type { SuppressionRow as Row } from "~/features/suppressions/server/schema";
import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";

const REASONS = {
  bounced: "The address does not take e-mail",
  complained: "Reported an e-mail as spam",
  manual: "Blocked by hand",
};

export function SuppressionRow({ row }: { row: Row }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const moment = useMoment();
  const isAdmin = useIsAdmin();
  const remove = useMutation(
    trpc.suppressions.remove.mutationOptions({
      onSuccess: () => toast.success(`${row.address} can get e-mail again.`),
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.suppressions.pathFilter()),
    }),
  );
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-sm font-medium">{row.address}</p>
        <p className="text-caption text-fg-muted">
          {REASONS[row.reason]}, {moment(row.createdAt)}
        </p>
      </div>
      {row.emailId ? (
        <Link
          to="/emails/$emailId"
          params={{ emailId: row.emailId }}
          className="text-caption text-fg-muted hover:text-fg shrink-0 transition-colors"
        >
          Open the e-mail
        </Link>
      ) : isAdmin ? (
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Allow e-mail again"
          loading={remove.isPending}
          onConfirm={() => remove.mutate({ id: row.id })}
        >
          Remove
        </ConfirmButton>
      ) : null}
    </li>
  );
}
