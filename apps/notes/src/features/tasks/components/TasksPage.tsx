import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { ViewSwitch } from "~/features/shell/components/ViewSwitch";
import { QuickTask } from "~/features/tasks/components/QuickTask";
import { TaskItem } from "~/features/tasks/components/TaskItem";
import { useCheckTask } from "~/features/tasks/components/use-check-task";
import {
  openTasks,
  recentlyDone,
  TASK_GROUPS,
  taskGroup,
  todayIn,
} from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

export function TasksPage() {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const { data } = useSuspenseQuery(trpc.pages.list.queryOptions());
  const check = useCheckTask();
  const today = todayIn(session.timeZone);
  const open = openTasks(data.pages);
  const done = recentlyDone(data.pages);
  const groups = TASK_GROUPS.map((group) => ({
    ...group,
    tasks: open.filter((task) => taskGroup(task.plan, today) === group.id),
  })).filter((group) => group.tasks.length > 0);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <ViewSwitch />
      <PageHeader
        title="Tasks"
        description={
          open.length === 0
            ? "Nothing open. A task stays here until you tick it off."
            : `${open.length} open, soonest due first.`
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
