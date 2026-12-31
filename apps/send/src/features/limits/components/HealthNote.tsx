import type { sendingHealth } from "~/features/limits/server/pause";
import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";

type Health = Awaited<ReturnType<typeof sendingHealth>>;

function share(part: number, whole: number) {
  return `${((100 * part) / whole).toFixed(1)}%`;
}

export function HealthNote({ health }: { health: Health }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const resume = useMutation(
    trpc.health.resume.mutationOptions({
      onSuccess: () => toast.success("Sending works again."),
      onError: (error) => toast.error(error.message),
      onSettled: () => queryClient.invalidateQueries(trpc.health.pathFilter()),
    }),
  );
  if (health.pausedAt) {
    return (
      <div className="bg-del-bg rounded-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="text-sm">
          <strong className="font-semibold">Sending is paused.</strong>{" "}
          {health.pauseReason} Clean your address lists before you resume.
        </p>
        {isAdmin ? (
          <ConfirmButton
            size="sm"
            confirmLabel="Yes, send again"
            loading={resume.isPending}
            onConfirm={() => resume.mutate()}
          >
            Resume sending
          </ConfirmButton>
        ) : null}
      </div>
    );
  }
  if (!health.sent) return null;
  return (
    <p className="text-fg-muted text-sm">
      Last 30 days: {health.sent} e-mails sent,{" "}
      {share(health.bounced, health.sent)} bounced,{" "}
      {share(health.complained, health.sent)} reported as spam.
    </p>
  );
}
