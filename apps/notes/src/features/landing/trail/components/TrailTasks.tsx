import { useState } from "react";
import { cn } from "@soroi/ui";
import { Circle, CircleCheck } from "lucide-react";

const TASKS = [
  { title: "Call the chimney sweep", due: "Yesterday", late: true },
  { title: "Buy a new axe handle", due: "Today", late: false },
  { title: "Return Jaan's trailer", due: "Friday", late: false },
  { title: "Frame the drawing from Liis", due: null, late: false },
];

// The task list of the app. A ticked task gets a line through it and leaves, like in the app.
export function TrailTasks() {
  const [done, setDone] = useState<string[]>([]);
  const left = TASKS.length - done.length;
  return (
    <div className="bg-raised/60 rounded-panel flex min-h-80 flex-col gap-2 p-4 sm:p-6">
      <p aria-live="polite" className="text-fg-muted px-2 text-sm font-medium">
        {left === 0 ? "Nothing left. Time to swim." : `${left} open`}
      </p>
      <ul className="flex flex-col">
        {TASKS.map((task) => {
          const ticked = done.includes(task.title);
          return (
            <li
              key={task.title}
              className="trail-task"
              data-done={ticked || undefined}
            >
              <button
                type="button"
                disabled={ticked}
                onClick={() => setDone([...done, task.title])}
                className="hover:not-disabled:bg-surface rounded-control flex min-h-0 w-full cursor-pointer items-center gap-3 overflow-hidden px-2 text-left transition-colors duration-150"
              >
                {ticked ? (
                  <CircleCheck className="text-accent size-5 shrink-0" />
                ) : (
                  <Circle className="text-fg-subtle size-5 shrink-0" />
                )}
                <span
                  className={cn(
                    "flex-1 truncate py-3.5 text-lg font-medium",
                    ticked && "text-fg-subtle line-through",
                  )}
                >
                  {task.title}
                </span>
                {task.due ? (
                  <span
                    className={cn(
                      "text-sm",
                      task.late && !ticked ? "text-danger" : "text-fg-muted",
                    )}
                  >
                    {task.due}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {left < TASKS.length ? (
        <button
          type="button"
          onClick={() => setDone([])}
          className="text-fg-muted hover:text-fg mt-auto h-11 cursor-pointer self-start px-2 text-sm font-medium transition-colors duration-150"
        >
          Put them back
        </button>
      ) : null}
    </div>
  );
}
