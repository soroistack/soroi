import type { ReactNode } from "react";
import type { PagePlan } from "~/features/pages/plan";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Circle, CircleCheck } from "lucide-react";
import { pageTitle } from "~/features/pages/page-cache";
import { dueLabel } from "~/features/tasks/tasks";

type Task = {
  id: string;
  title: string;
  excerpt: string;
  plan: PagePlan | null;
};

export function TaskItem({
  task,
  today,
  onCheck,
  action,
}: {
  task: Task;
  today: string;
  onCheck: (done: boolean) => void;
  action?: ReactNode;
}) {
  const done = task.plan?.done === true;
  const when = task.plan?.when;
  const late =
    !done && when !== null && when !== undefined && when.date < today;
  const excerpt = task.excerpt.replace(/\s+/g, " ").trim();
  return (
    <li className="group rounded-control hover:bg-raised/60 flex items-start gap-3 px-3 py-2.5 transition-colors">
      <button
        type="button"
        aria-pressed={done}
        aria-label={done ? "Open again" : "Mark done"}
        title={done ? "Open again" : "Mark done"}
        onClick={() => onCheck(!done)}
        className={cn(
          "text-fg-subtle hover:text-accent -m-1 shrink-0 cursor-pointer p-1 transition-colors",
          done && "text-accent",
        )}
      >
        {done ? (
          <CircleCheck className="size-5" />
        ) : (
          <Circle className="size-5" />
        )}
      </button>
      <Link
        to="/p/$pageId"
        params={{ pageId: task.id }}
        className="flex min-w-0 flex-1 flex-col gap-0.5"
      >
        <span
          className={cn(
            "truncate font-medium",
            done && "text-fg-subtle line-through",
          )}
        >
          {pageTitle(task.title)}
        </span>
        {excerpt && !done ? (
          <span className="text-fg-subtle text-caption truncate">
            {excerpt}
          </span>
        ) : null}
      </Link>
      {when ? (
        <span
          className={cn(
            "text-caption shrink-0 pt-0.5 tabular-nums",
            late ? "text-danger" : "text-fg-subtle",
          )}
        >
          {dueLabel(when.date, today)}
          {when.time ? `, ${when.time}` : ""}
        </span>
      ) : null}
      {action}
    </li>
  );
}
