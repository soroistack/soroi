import type { NotesTask } from "~/features/tasks/plan";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// The date and task state of a Soroi Notes page. Changes save to the page in Notes.
export function TaskDialog({
  task,
  onClose,
}: {
  task: NotesTask;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(task.when.date);
  const [time, setTime] = useState(task.when.time ?? "");
  const [endDate, setEndDate] = useState(task.when.endDate ?? "");
  const [endTime, setEndTime] = useState(task.when.endTime ?? "");
  const [isTask, setIsTask] = useState(task.done !== null);
  const [done, setDone] = useState(task.done === true);

  const setPlan = useMutation(
    trpc.tasks.setPlan.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.events.agenda.pathKey(),
        });
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  function save() {
    setPlan.mutate({
      pageId: task.pageId,
      when: {
        date,
        time: time || null,
        endDate: endDate || null,
        endTime: time ? endTime || null : null,
      },
      done: isTask ? done : null,
    });
  }

  return (
    <Modal title={task.title} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <a
          href={appUrl("notes", SOROI_DOMAIN, `/p/${task.pageId}`)}
          className="text-fg-muted hover:text-fg flex w-fit items-center gap-1.5 text-sm"
        >
          <ExternalLink className="size-3.5" />
          Open the page in Soroi Notes
        </a>
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Starts</span>
            <input
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={field}
            />
          </label>
          <input
            type="time"
            aria-label="Start time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={cn(field, "w-32")}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Ends (optional)</span>
            <input
              type="date"
              min={date}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className={field}
            />
          </label>
          <input
            type="time"
            aria-label="End time"
            disabled={!time}
            value={time ? endTime : ""}
            onChange={(event) => setEndTime(event.target.value)}
            className={cn(field, "w-32 disabled:opacity-50")}
          />
        </div>
        <p className="text-fg-subtle text-caption">
          Without a time the page takes the whole day.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={isTask}
              onChange={(event) => setIsTask(event.target.checked)}
              className="accent-accent size-4"
            />
            This page is a task
          </label>
          {isTask ? (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={done}
                onChange={(event) => setDone(event.target.checked)}
                className="accent-accent size-4"
              />
              Done
            </label>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            loading={setPlan.isPending && setPlan.variables?.when === null}
            onClick={() =>
              setPlan.mutate({
                pageId: task.pageId,
                when: null,
                done: isTask ? done : null,
              })
            }
          >
            Remove date
          </Button>
          <Button onClick={onClose} className="ml-auto">
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={setPlan.isPending && setPlan.variables?.when !== null}
          >
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
