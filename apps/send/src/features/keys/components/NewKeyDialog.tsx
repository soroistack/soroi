import type { KeyAccess } from "~/features/keys/server/schema";
import { useState } from "react";
import { Button, cn, inputClasses, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SetupCode } from "~/features/keys/components/SetupCode";
import { useTRPC } from "~/platform/trpc-client";
import { CodeField } from "~/ui/CodeField";

export function NewKeyDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [access, setAccess] = useState<KeyAccess>("send");
  const create = useMutation(
    trpc.keys.create.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.keys.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );

  if (create.data) {
    return (
      <Modal title="Copy the key now" onClose={onClose} wide>
        <p className="text-fg-muted text-sm">
          This is the only time you see it. If you lose it, make a new one.
        </p>
        <CodeField label="Key" value={create.data.key} />
        <SetupCode apiKey={create.data.key} />
        <Button variant="primary" className="self-end" onClick={onClose}>
          I have it
        </Button>
      </Modal>
    );
  }

  return (
    <Modal title="New API key" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ name, access });
        }}
      >
        <TextField
          label="App"
          placeholder="Online shop"
          value={name}
          maxLength={60}
          required
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">What it can do</span>
          <select
            value={access}
            onChange={(event) => setAccess(event.target.value as KeyAccess)}
            className={cn(inputClasses, "h-10")}
          >
            <option value="send">Only send</option>
            <option value="full">Send, read e-mails and cancel them</option>
          </select>
        </label>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          loading={create.isPending}
        >
          Make key
        </Button>
      </form>
    </Modal>
  );
}
