import type { MemberColorId } from "@soroi/suite";
import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import { useState } from "react";
import { Button, ConfirmButton, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ColorPicker } from "~/features/calendars/components/ColorPicker";
import { FeedSection } from "~/features/calendars/components/FeedSection";
import { SharingSection } from "~/features/calendars/components/SharingSection";
import { useTRPC } from "~/platform/trpc-client";

export function CalendarSettingsDialog({
  calendar,
  workspaceName,
  onClose,
}: {
  calendar: VisibleCalendarRow;
  workspaceName: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState(calendar.name);
  const [color, setColor] = useState<MemberColorId>(calendar.color);
  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: trpc.calendars.list.queryKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: trpc.events.agenda.pathKey(),
    });
  };
  const update = useMutation(
    trpc.calendars.update.mutationOptions({
      onSuccess: () => {
        refresh();
        toast.success("Saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.calendars.remove.mutationOptions({
      onSuccess: () => {
        refresh();
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const changed = name.trim() !== calendar.name || color !== calendar.color;

  return (
    <Modal title="Calendar settings" onClose={onClose} wide>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate({ calendarId: calendar.id, name, color });
        }}
      >
        <TextField
          label="Name"
          value={name}
          required
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
        />
        <ColorPicker value={color} onChange={setColor} />
        <Button
          type="submit"
          disabled={!changed}
          loading={update.isPending}
          className="self-start"
        >
          Save name and colour
        </Button>
      </form>
      {calendar.feed ? <FeedSection calendar={calendar} /> : null}
      <SharingSection calendarId={calendar.id} workspaceName={workspaceName} />
      <div className="border-line flex items-center gap-3 border-t pt-4">
        <p className="text-fg-subtle text-caption flex-1">
          Deleting removes its events for everyone who sees it.
        </p>
        <ConfirmButton
          variant="ghost"
          size="sm"
          loading={remove.isPending}
          confirmLabel="Delete for good"
          onConfirm={() => remove.mutate({ calendarId: calendar.id })}
        >
          Delete calendar
        </ConfirmButton>
      </div>
    </Modal>
  );
}
