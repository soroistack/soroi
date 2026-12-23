import type { WhatsAppSetup } from "~/features/channels/server/whatsapp-signup";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  loadFacebookSdk,
  openWhatsAppSignup,
} from "~/features/channels/whatsapp-signup-window";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

export function ConnectWhatsAppDialog({
  setup,
  onClose,
}: {
  setup: WhatsAppSetup;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [pin, setPin] = useState("");
  // Loaded before the click: browsers block a window that opens later.
  const sdk = useQuery({
    queryKey: ["facebook-sdk"],
    queryFn: () => loadFacebookSdk(setup),
    staleTime: Infinity,
    retry: false,
  });
  const connect = useMutation({
    mutationFn: async () => {
      const signup = await openWhatsAppSignup(setup);
      if (!signup) return false;
      await trpcClient.channels.connectWhatsApp.mutate({ ...signup, pin });
      return true;
    },
    onSuccess: async (connected) => {
      if (!connected) return;
      await queryClient.invalidateQueries(trpc.channels.list.pathFilter());
      toast.success("Connected. New messages show in the inbox.");
      onClose();
    },
  });
  const problem = sdk.error ?? connect.error;
  return (
    <Modal title="Connect WhatsApp" onClose={onClose}>
      <p className="text-fg-muted text-sm">
        Meta opens its own window. Pick or add your business number there. A
        number that you use in the WhatsApp phone app must leave the app first.
      </p>
      <p className="text-fg-muted text-sm">
        Meta bills your business for WhatsApp answers above its free monthly
        amount. Add a payment method in WhatsApp Manager, or answers may stop.
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate();
        }}
      >
        <TextField
          label="Six-digit PIN for this number"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          required
        />
        <p className="text-fg-muted text-caption">
          Pick a new PIN and write it down: WhatsApp asks for it when the number
          moves. If the number has a PIN already, type that one. Soroi does not
          keep it.
        </p>
        {problem ? (
          <p role="alert" className="text-danger text-sm">
            {problem.message}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={connect.isPending}
            disabled={pin.length !== 6 || !sdk.data}
          >
            Continue at Meta
          </Button>
        </div>
      </form>
    </Modal>
  );
}
