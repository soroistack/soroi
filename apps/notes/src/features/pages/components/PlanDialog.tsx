import type { PagePlan } from "~/features/pages/plan";
import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { tidyPlan } from "~/features/pages/plan";

// Date, optional times and the task box. Saving leaves the desktop reminder as it was.
export function PlanDialog({
  plan,
  today,
  pending,
  onSave,
  onClose,
}: {
  plan: PagePlan | null;
  today: string;
  pending: boolean;
  onSave: (plan: PagePlan | null) => void;
  onClose: () => void;
}) {
  const when = plan?.when;
  const [date, setDate] = useState(when?.date ?? today);
  const [time, setTime] = useState(when?.time ?? "");
  const [endDate, setEndDate] = useState(when?.endDate ?? "");
  const [endTime, setEndTime] = useState(when?.endTime ?? "");
  const [task, setTask] = useState(
    plan?.done !== null && plan?.done !== undefined,
  );

  function save() {
    onSave(
      tidyPlan({
        when: date
          ? {
              date,
              time: time || null,
              endDate: endDate || null,
              endTime: time && endTime ? endTime : null,
              remind: when?.remind ?? null,
            }
          : null,
        done: task ? (plan?.done ?? false) : null,
      }),
    );
  }

  return (
    <Modal title="Date" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1.5 sm:gap-x-3">
          <span className="text-sm font-medium">Starts</span>
          <span className="text-fg-subtle text-sm">Time</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Start date"
            className={cn(inputClasses, "h-10 max-sm:px-1.5")}
          />
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-label="Start time"
            className={cn(inputClasses, "h-10 w-32 max-sm:w-28 max-sm:px-1.5")}
          />
          <span className="mt-2 text-sm font-medium">Ends</span>
          <span className="text-fg-subtle mt-2 text-sm">Time</span>
          <input
            type="date"
            value={endDate}
            min={date}
            onChange={(event) => setEndDate(event.target.value)}
            aria-label="End date"
            className={cn(inputClasses, "h-10 max-sm:px-1.5")}
          />
          <input
            type="time"
            value={endTime}
            disabled={!time}
            onChange={(event) => {
              setEndTime(event.target.value);
              if (!endDate) setEndDate(date);
            }}
            aria-label="End time"
            className={cn(inputClasses, "h-10 w-32 max-sm:w-28 max-sm:px-1.5")}
          />
        </div>
        <p className="text-fg-subtle text-caption">
          Without a time the page takes the whole day. It shows on its day in
          Soroi Calendar.
        </p>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={task}
            onChange={(event) => setTask(event.target.checked)}
            className="accent-accent size-4"
          />
          This page is a task
        </label>
        <div className="flex items-center gap-2">
          {plan ? (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => onSave(null)}
            >
              Remove date
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            loading={pending}
            className="ml-auto"
          >
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
