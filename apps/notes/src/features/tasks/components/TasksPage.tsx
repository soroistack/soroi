import { PageHeader } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { ViewSwitch } from "~/features/shell/components/ViewSwitch";
import { QuickTask } from "~/features/tasks/components/QuickTask";
import { TaskItem } from "~/features/tasks/components/TaskItem";
import { TaskSettingsButton } from "~/features/tasks/components/TaskSettingsButton";
import { useCheckTask } from "~/features/tasks/components/use-check-task";
import { useTaskLists } from "~/features/tasks/components/use-task-lists";
import { TASK_GROUPS, taskGroup } from "~/features/tasks/tasks";

export function TasksPage() {
  const { check } = useCheckTask();
  const { today, backlogDays, active, backlog, done } = useTaskLists();
  const groups = TASK_GROUPS.map((group) => ({
    ...group,
    tasks: active.filter((task) => taskGroup(task.plan, today) === group.id),
  })).filter((group) => group.tasks.length > 0);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <ViewSwitch />
      <PageHeader
        title="Tasks"
        description={
          active.length === 0
            ? "Nothing open. A task stays here until you tick it off."
            : `${active.length} open, soonest due first.`
        }
        actions={
          <>
            {backlog.length > 0 ? (
              <Link
                to="/backlog"
                className="rounded-control text-fg-muted hover:bg-raised/70 hover:text-fg text-caption flex h-8 items-center gap-2 px-3 font-medium"
              >
                <Archive className="size-4" />
                {backlog.length} in backlog
              </Link>
            ) : null}
            <TaskSettingsButton backlogDays={backlogDays} />
          </>
        }
      />
      <QuickTask today={today} />
      {groups.map((group) => (
        <section key={group.id} className="flex flex-col gap-1">
          <h2
            className={
              group.id === "late"
                ? "text-danger px-3 text-sm font-medium"
                : "text-fg-muted px-3 text-sm font-medium"
            }
          >
            {group.title}
            <span className="text-fg-subtle ml-2 tabular-nums">
              {group.tasks.length}
            </span>
          </h2>
          <ul className="flex flex-col">
            {group.tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                today={today}
                onCheck={(next) => check(task, next)}
              />
            ))}
          </ul>
        </section>
      ))}
      {done.length > 0 ? (
        <details className="group flex flex-col gap-1">
          <summary className="text-fg-subtle hover:text-fg cursor-pointer px-3 text-sm font-medium select-none">
            Recently done
          </summary>
          <ul className="mt-1 flex flex-col">
            {done.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                today={today}
                onCheck={(next) => check(task, next)}
              />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
