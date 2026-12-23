import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import {
  inBacklog,
  openTasks,
  recentlyDone,
  todayIn,
} from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

// The open tasks split into the main list and the backlog by the person's setting.
export function useTaskLists() {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const { data } = useSuspenseQuery(trpc.pages.list.queryOptions());
  const { data: settings } = useSuspenseQuery(
    trpc.tasks.settings.queryOptions(),
  );
  const today = todayIn(session.timeZone);
  const stale = (row: (typeof data.pages)[number]) =>
    inBacklog(row, today, session.timeZone, settings.backlogDays);
  const open = openTasks(data.pages);
  return {
    today,
    backlogDays: settings.backlogDays,
    active: open.filter((row) => !stale(row)),
    backlog: open.filter(stale),
    done: recentlyDone(data.pages),
  };
}
