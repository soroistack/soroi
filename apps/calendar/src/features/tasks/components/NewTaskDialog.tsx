import type { TaskDraft } from "~/features/tasks/plan";
import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { DateField } from "~/features/fields/components/DateField";
import { TimeField } from "~/features/fields/components/TimeField";
import { useHour12 } from "~/features/session/use-hour12";
import { KindSwitch } from "~/features/views/components/KindSwitch";
import { weekdayName } from "~/features/views/format";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// A new open task in Soroi Notes. Notes pages belong to a workspace, so the person picks one when they have several.
export function NewTaskDialog({
  initial,
  workspaces,
  workspaceId,
  onEvent,
  onClose,
}: {
  initial: TaskDraft;
  workspaces: { id: string; name: string }[];
  workspaceId: string;
  onEvent: (draft: TaskDraft) => void;
  onClose: () => void;
}) {
  const hour12 = useHour12();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const list = useCalendarList();
  const [draft, setDraft] = useState(initial);
  const [workspace, setWorkspace] = useState(workspaceId);
  const set = (changes: Partial<TaskDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const create = useMutation(
    trpc.tasks.create.mutationOptions({
      onSuccess: () => {
        if (!list.notesActive) list.setNotesActive(true);
        void queryClient.invalidateQueries({
          queryKey: trpc.events.agenda.pathKey(),
        });
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Modal title="New task" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({
            workspaceId: workspace,
            title: draft.title,
            when: {
              date: draft.date,
              time: draft.time || null,
              endDate: null,
              endTime: null,
            },
          });
        }}
      >
        <KindSwitch
          kind="task"
          onKind={(kind) => (kind === "event" ? onEvent(draft) : undefined)}
        />
        <input
          value={draft.title}
          onChange={(event) => set({ title: event.target.value })}
          placeholder="Title"
          aria-label="Title"
          autoFocus
          required
          maxLength={200}
          className={cn(inputClasses, "h-11 text-base font-medium")}
        />
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="task-due" className="text-sm font-medium">
              Due{" "}
              <span className="text-fg-subtle font-normal">
                {weekdayName(draft.date)}
              </span>
            </label>
            <DateField
              id="task-due"
              required
              value={draft.date}
              onChange={(date) => set({ date })}
            />
          </div>
          <TimeField
            aria-label="Time (optional)"
            hour12={hour12}
            value={draft.time}
            onChange={(time) => set({ time })}
            className="w-32"
          />
        </div>
        {workspaces.length > 1 ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Workspace</span>
            <select
              value={workspace}
              onChange={(event) => setWorkspace(event.target.value)}
              className={cn(field, "cursor-pointer")}
            >
              {workspaces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="text-fg-subtle text-caption">
          Saved as a task in Soroi Notes.
        </p>
        <div className="flex items-center gap-2">
          <Button onClick={onClose} className="ml-auto">
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
