import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";

export function PausedDomain({
  domain,
  reason,
}: {
  domain: string;
  reason: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const resume = useMutation(
    trpc.health.resume.mutationOptions({
      onSuccess: () => toast.success(`${domain} sends again.`),
      onError: (error) => toast.error(error.message),
      onSettled: () => queryClient.invalidateQueries(trpc.health.pathFilter()),
    }),
  );
  return (
    <div className="bg-del-bg rounded-panel flex flex-wrap items-center justify-between gap-4 p-5">
      <p className="text-sm">
        <strong className="font-semibold">{domain} is paused.</strong> {reason}{" "}
        Clean your address lists before you resume.
      </p>
      {isAdmin ? (
        <ConfirmButton
          size="sm"
          confirmLabel="Yes, send again"
          loading={resume.isPending}
          onConfirm={() => resume.mutate({ domain })}
        >
          Resume sending
        </ConfirmButton>
      ) : null}
    </div>
  );
}
