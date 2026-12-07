import { useRef, useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus } from "lucide-react";
import { toast } from "sonner";
import { putInList } from "~/features/pages/page-cache";
import { dueLabel, parseQuickTask } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

// One line adds a task and keeps the focus, so several go in a row. A date word at the end, like
// "tomorrow" or "friday", becomes the due date; the date field wins over it.
export function QuickTask({ today }: { today: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [pickedDate, setPickedDate] = useState("");
  const parsed = parseQuickTask(text, today);
  const date = pickedDate || parsed.date;
  const create = useMutation(
    trpc.pages.create.mutationOptions({
      onSuccess: (created) => putInList(queryClient, trpc, created),
      onError: (error, variables) => {
        toast.error(`Not added: ${error.message}`);
        setText((current) => current || (variables.title ?? ""));
      },
    }),
  );

  function add() {
    if (!parsed.title) return;
    create.mutate({
      title: parsed.title,
      plan: {
        when: date
          ? { date, time: null, endDate: null, endTime: null, remind: null }
          : null,
        done: false,
      },
    });
    setText("");
    setPickedDate("");
    input.current?.focus();
  }

  return (
    <form
      className="bg-surface rounded-panel flex flex-col gap-2 p-2 sm:flex-row sm:items-center"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <input
        ref={input}
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Add a task, like “Pay invoice tomorrow”"
        title="End with today, tomorrow, a weekday or “in 3 days” to set the due date."
        aria-label="New task"
        enterKeyHint="done"
        className={cn(inputClasses, "h-11 text-base sm:flex-1")}
      />
      <div className="flex items-center gap-2">
        <label
          className={cn(
            "rounded-control text-fg-subtle hover:bg-raised/70 relative flex h-11 cursor-pointer items-center gap-2 px-3 text-sm",
            date && "text-accent",
          )}
        >
          <CalendarDays className="size-4" />
          <span className="tabular-nums">
            {date ? dueLabel(date, today) : "Due date"}
          </span>
          <input
            type="date"
            value={date ?? ""}
            min={today}
            onChange={(event) => setPickedDate(event.target.value)}
            onClick={(event) => event.currentTarget.showPicker?.()}
            aria-label="Due date"
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <Button
          type="submit"
          variant="primary"
          disabled={!parsed.title}
          className="h-11 flex-1 sm:flex-none"
        >
          <Plus />
          Add
        </Button>
      </div>
    </form>
  );
}
