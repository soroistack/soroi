import { Button, PageHeader } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, ChevronLeft } from "lucide-react";
import { TaskItem } from "~/features/tasks/components/TaskItem";
import { TaskSettingsButton } from "~/features/tasks/components/TaskSettingsButton";
import { useCheckTask } from "~/features/tasks/components/use-check-task";
import { useTaskLists } from "~/features/tasks/components/use-task-lists";
import { backlogRule } from "~/features/tasks/tasks";

// Open tasks nobody touched for a while. They wait here instead of filling the main list.
export function BacklogPage() {
  const { check, revive } = useCheckTask();
  const { today, backlogDays, backlog } = useTaskLists();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <Link
        to="/tasks"
        className="text-fg-subtle hover:text-fg flex w-fit items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" />
        Tasks
      </Link>
      <PageHeader
        title="Backlog"
        description={backlogRule(backlogDays)}
        actions={
          <TaskSettingsButton backlogDays={backlogDays} label="Settings" />
        }
      />
      {backlog.length === 0 ? (
        <p className="text-fg-subtle px-3 text-sm">The backlog is empty.</p>
      ) : (
        <ul className="flex flex-col">
          {backlog.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              today={today}
              onCheck={(next) => check(task, next)}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="-my-1 shrink-0"
                  onClick={() => revive(task)}
                >
                  <ArrowUpLeft />
                  <span className="hidden sm:inline">Back to tasks</span>
                </Button>
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
