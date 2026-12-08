import type { NotesTask } from "~/features/tasks/plan";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// The date of a Soroi Notes page, and a quick Done for tasks. Other task fields are edited in Notes.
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
  const isOpenTask = task.done === false;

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

  function save(done: boolean | null = task.done) {
    setPlan.mutate({
      pageId: task.pageId,
      when: {
        date,
        time: time || null,
        endDate: endDate || null,
        endTime: time ? endTime || null : null,
      },
      done,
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
        <div className="flex items-center gap-2">
          <Button onClick={onClose}>Cancel</Button>
          {isOpenTask ? (
            <>
              <Button
                type="submit"
                className="ml-auto"
                loading={setPlan.isPending && setPlan.variables?.done === false}
              >
                Save
              </Button>
              <Button
                variant="primary"
                loading={setPlan.isPending && setPlan.variables?.done === true}
                onClick={() => save(true)}
              >
                <Check className="size-4" />
                Done
              </Button>
            </>
          ) : (
            <>
              {task.done ? (
                <Button
                  variant="ghost"
                  className="ml-auto"
                  loading={
                    setPlan.isPending && setPlan.variables?.done === false
                  }
                  onClick={() => save(false)}
                >
                  Not done
                </Button>
              ) : null}
              <Button
                type="submit"
                variant="primary"
                className={task.done ? undefined : "ml-auto"}
                loading={
                  setPlan.isPending && setPlan.variables?.done === task.done
                }
              >
                Save
              </Button>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
}
