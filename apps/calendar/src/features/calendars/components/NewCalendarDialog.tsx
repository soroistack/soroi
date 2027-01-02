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
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [color, setColor] = useState<MemberColorId>("sky");
  const [link, setLink] = useState("");
  const done = {
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.calendars.list.queryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: trpc.events.agenda.pathKey(),
      });
      onClose();
    },
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const create = useMutation(trpc.calendars.create.mutationOptions(done));
  const subscribe = useMutation(trpc.calendars.subscribe.mutationOptions(done));
  const fromLink = link.trim() !== "";

  return (
    <Modal title="New calendar" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (fromLink) subscribe.mutate({ url: link, name, color });
          else create.mutate({ id, name, color });
        }}
      >
        <TextField
          label="Name"
          value={name}
          autoFocus
          required={!fromLink}
          maxLength={80}
          placeholder={fromLink ? "The calendar's own name" : "Work"}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="iCal link (optional)"
          value={link}
          maxLength={2000}
          placeholder="https://… .ics or webcal://…"
          onChange={(event) => setLink(event.target.value)}
        />
        <p className="text-fg-subtle text-caption -mt-3">
          Shows a calendar from Google, Outlook or iCloud on the web, the
          desktop app and the phone. In Google Calendar: Settings, the calendar,
          then &ldquo;Secret address in iCal format&rdquo;. Its events change
          only at the source.
        </p>
        <ColorPicker value={color} onChange={setColor} />
        <p className="text-fg-subtle text-caption">
          Only you see it until you share it from its settings.
        </p>
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending || subscribe.isPending}
          className="self-end"
        >
          {fromLink ? "Add calendar" : "Create calendar"}
        </Button>
      </form>
    </Modal>
  );
}
