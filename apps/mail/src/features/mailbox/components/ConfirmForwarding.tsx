import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useBox } from "~/features/mailbox/components/use-box";
import { useTRPC } from "~/platform/trpc-client";

export function ConfirmForwarding({
  forwarding,
}: {
  forwarding: {
    email: string;
    code: string | null;
    confirmed: boolean;
    hasLink: boolean;
  };
}) {
  const trpc = useTRPC();
  const box = useBox();
  const queryClient = useQueryClient();
  const confirm = useMutation(
    trpc.mailbox.confirmForwarding.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.mailbox.setup.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  const { email, code } = forwarding;
  if (forwarding.confirmed)
    return (
      <p className="bg-add-bg rounded-control px-4 py-3 text-sm">
        {email} may forward here. If no mail comes, reload Gmail&apos;s
        settings, pick Forward a copy of incoming mail, and save.
      </p>
    );
  return (
    <div className="bg-raised/60 rounded-control flex flex-col gap-3 px-4 py-3 text-sm">
      <p>
        <span className="font-medium">{email}</span> wants to forward its mail
        here. Confirm it only if this is your Gmail.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {forwarding.hasLink ? (
          <Button
            size="sm"
            variant="primary"
            loading={confirm.isPending}
            onClick={() => confirm.mutate({ box })}
          >
            Confirm forwarding
          </Button>
        ) : null}
        {code ? (
          <p className="text-fg-muted">
            {forwarding.hasLink ? "Or type" : "Type"} this code into Gmail:{" "}
            <code className="text-fg font-mono select-all">{code}</code>
          </p>
        ) : null}
      </div>
    </div>
  );
}
