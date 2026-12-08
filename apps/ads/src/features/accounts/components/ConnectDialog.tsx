import type { Platform } from "~/features/platforms/platform";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { platformName } from "~/features/platforms/platform";
import { useTRPC } from "~/platform/trpc-client";

// Google and Meta access is not set up yet (KAA-85), so connecting makes a demo account with made-up traffic.
export function ConnectDialog({
  platform,
  onClose,
}: {
  platform: Platform;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState(
    platform === "google" ? "Google Ads account" : "Meta ad account",
  );
  const connect = useMutation(
    trpc.accounts.connectDemo.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success(`${platformName[platform]} connected.`);
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title={`Connect ${platformName[platform]}`} onClose={onClose}>
      <p className="text-fg-muted text-sm">
        Soroi Ads cannot sign in to {platformName[platform]} yet. Connect a demo
        account to try it: it has a few campaigns with made-up numbers, and
        every change stays in Soroi.
      </p>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate({ platform, name });
        }}
      >
        <TextField
          label="Account name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={connect.isPending}>
            Connect demo account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
