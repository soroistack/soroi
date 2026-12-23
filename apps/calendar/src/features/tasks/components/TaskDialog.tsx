import type { NotesTask } from "~/features/tasks/plan";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, cn, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { DateField } from "~/features/fields/components/DateField";
import { TimeField } from "~/features/fields/components/TimeField";
import { useHour12 } from "~/features/session/use-hour12";
import { todayIn } from "~/features/views/days";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// The date of a Soroi Notes page, and a quick Done for tasks. Other task fields are edited in Notes.
// With calendarId the page can turn into an event there.
export function TaskDialog({
  task,
  calendarId,
  timeZone,
  onClose,
}: {
  task: NotesTask;
  calendarId?: string;
  timeZone: string;
  onClose: () => void;
}) {
  const hour12 = useHour12();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(task.undated ? "" : task.when.date);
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

  const toEvent = useMutation(
    trpc.tasks.toEvent.mutationOptions({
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
      when: date
        ? {
            date,
            time: time || null,
            endDate: endDate || null,
            endTime: time ? endTime || null : null,
          }
        : null,
      done,
      today: todayIn(timeZone),
    });
  }

  return (
    <Modal title={task.title} onClose={onClose}>
      <form
        className="flex flex-col gap-3 sm:gap-4"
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
        <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="task-start" className="text-sm font-medium">
              Starts
            </label>
            <DateField
              id="task-start"
              required={!task.undated}
              value={date}
              onChange={setDate}
            />
          </div>
          <TimeField
            aria-label="Start time"
            hour12={hour12}
            value={time}
            onChange={setTime}
            className="w-28 sm:w-32"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="task-end" className="text-sm font-medium">
              Ends (optional)
            </label>
            <DateField
              id="task-end"
              min={date}
              value={endDate}
              onChange={setEndDate}
            />
          </div>
          <TimeField
            aria-label="End time"
            hour12={hour12}
            disabled={!time}
            value={time ? endTime : ""}
            onChange={setEndTime}
            className="w-28 sm:w-32"
          />
        </div>
        <div className="flex flex-wrap-reverse items-center gap-2 sm:flex-nowrap">
          <Button onClick={onClose} className="max-sm:flex-1">
            Cancel
          </Button>
          {calendarId && !task.undated ? (
            <Button
              variant="ghost"
              className="max-sm:flex-1"
              loading={toEvent.isPending}
              onClick={() =>
                toEvent.mutate({ pageId: task.pageId, calendarId, timeZone })
              }
            >
              Make it an event
            </Button>
          ) : null}
          {isOpenTask ? (
            <>
              <Button
                type="submit"
                className="ml-auto max-sm:w-full"
                loading={setPlan.isPending && setPlan.variables?.done === false}
              >
                Save
              </Button>
              <Button
                variant="primary"
                className="max-sm:w-full"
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
                  className="ml-auto max-sm:w-full"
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
                className={cn("max-sm:w-full", !task.done && "ml-auto")}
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
