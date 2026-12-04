import type { MemberColorId } from "@soroi/suite";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ColorPicker } from "~/features/calendars/components/ColorPicker";
import { useTRPC } from "~/platform/trpc-client";

export function NewCalendarDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [color, setColor] = useState<MemberColorId>("sky");
  const create = useMutation(
    trpc.calendars.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.calendars.list.queryKey(),
        });
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Modal title="New calendar" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ name, color });
        }}
      >
        <TextField
          label="Name"
          value={name}
          autoFocus
          required
          maxLength={80}
          placeholder="Work"
          onChange={(event) => setName(event.target.value)}
        />
        <ColorPicker value={color} onChange={setColor} />
        <p className="text-fg-subtle text-caption">
          Only you see it until you share it from its settings.
        </p>
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending}
          className="self-end"
        >
          Create calendar
        </Button>
      </form>
    </Modal>
  );
}
