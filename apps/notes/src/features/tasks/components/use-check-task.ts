import type { PagePlan } from "~/features/pages/plan";
import { tickedWhen } from "@soroi/suite/notes-plan";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { pageTitle, putInList } from "~/features/pages/page-cache";
import { todayIn } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

type Task = { id: string; title: string; plan: PagePlan | null };

// Ticks a task off, opens it again, or brings it back from the backlog. The list changes at once;
// a failed tick puts the task back. A tick moves the task to today and shows an Undo, which gives
// the old date back, because the task leaves the open list.
export function useCheckTask() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });
  const mutation = useMutation(trpc.pages.setPlan.mutationOptions());

  function put(task: Task, plan: PagePlan | null) {
    putInList(queryClient, trpc, { id: task.id, plan, updatedAt: new Date() });
    queryClient.setQueryData(
      trpc.pages.get.queryKey({ pageId: task.id }),
      (old) => old && { ...old, page: { ...old.page, plan } },
    );
  }

  function check(task: Task, done: boolean) {
    const before = task.plan;
    const when = before?.when ?? null;
    const plan = {
      when: done ? tickedWhen(when, todayIn(session.timeZone)) : when,
      done,
    };
    put(task, plan);
    mutation.mutate(
      { pageId: task.id, plan },
      {
        onError: (error) => {
          put(task, before);
          toast.error(`Not saved: ${error.message}`);
        },
      },
    );
    if (done) {
      toast(`Done: ${pageTitle(task.title)}`, {
        action: { label: "Undo", onClick: () => check(task, false) },
      });
    }
  }

  // Saving the same plan counts as activity, so the task leaves the backlog.
  function revive(task: Task) {
    put(task, task.plan);
    mutation.mutate(
      { pageId: task.id, plan: task.plan },
      { onError: (error) => toast.error(`Not saved: ${error.message}`) },
    );
  }

  return { check, revive };
}
