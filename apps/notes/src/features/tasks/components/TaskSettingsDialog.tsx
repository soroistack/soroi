import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BACKLOG_DAY_CHOICES } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

const choiceLabel = (days: number) =>
  days === 0 ? "Never" : `After ${days} days`;

export function TaskSettingsDialog({
  backlogDays,
  onClose,
}: {
  backlogDays: number;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [days, setDays] = useState(backlogDays);
  const save = useMutation(
    trpc.tasks.setBacklogDays.mutationOptions({
      onSuccess: (settings) => {
        queryClient.setQueryData(trpc.tasks.settings.queryKey(), settings);
        onClose();
      },
      onError: (error) => toast.error(`Not saved: ${error.message}`),
    }),
  );

  return (
    <Modal title="Task settings" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ backlogDays: days });
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Move to backlog</span>
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className={cn(inputClasses, "bg-raised text-fg h-10")}
          >
            {BACKLOG_DAY_CHOICES.map((choice) => (
              <option key={choice} value={choice} className="bg-raised text-fg">
                {choiceLabel(choice)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-fg-subtle text-caption">
          An open task goes to the backlog when nobody edited it and it had no
          due date in this time. A due date ahead keeps it in the list. Edit it
          or press Back to tasks to bring it back. Calendar shows only tasks
          that are not in the backlog on today.
        </p>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
