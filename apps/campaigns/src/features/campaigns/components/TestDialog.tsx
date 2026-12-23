import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function TestDialog({
  campaignId,
  onClose,
}: {
  campaignId: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const { user } = useSession();
  const [to, setTo] = useState(user.email);
  const send = useMutation(
    trpc.campaigns.sendTest.mutationOptions({
      onSuccess: () => {
        toast.success(`The test is on its way to ${to}.`);
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="Send a test" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate({ id: campaignId, to });
        }}
      >
        <TextField
          label="To"
          type="email"
          required
          autoFocus
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        <p className="text-fg-muted text-sm">
          The subject starts with "Test:". The unsubscribe link in it does
          nothing.
        </p>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          loading={send.isPending}
        >
          Send the test
        </Button>
      </form>
    </Modal>
  );
}
