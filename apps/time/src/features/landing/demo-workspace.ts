import type { inferRouterInputs } from "@trpc/server";
import type { CleanupItem } from "~/features/cleanup/server/service";
import type { ChangeRow, EntryRow } from "~/features/entries/server/service";
import type { LockRow } from "~/features/locks/server/service";
import type { SessionData } from "~/features/session/functions";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { findProblems } from "~/features/cleanup/problems";
import { addDays, localDate, mondayOf, zonedTime } from "~/features/clock/zone";
import {
  APRIL,
  clients,
  people,
  projects,
  wrongHours,
  ZONE,
} from "~/features/landing/demo-hours";

type Inputs = inferRouterInputs<AppRouter>;
type Times = { date: string; start: string; end: string | null };

const RECENT = [
  { description: "Planting plan", projectId: "courtyard" },
  { description: "Order the beach grass", projectId: "dunes" },
  { description: "Water the seedlings", projectId: "greenhouse" },
];

// An end before the start is the next day, like on the server.
function toInstants({ date, start, end }: Times, timeZone: string) {
  return {
    startedAt: zonedTime(date, start, timeZone),
    endedAt: end
      ? zonedTime(end < start ? addDays(date, 1) : date, end, timeZone)
      : null,
  };
}

const snapshot = (entry: EntryRow) => ({
  projectId: entry.projectId,
  description: entry.description,
  startedAt: entry.startedAt.toISOString(),
  endedAt: entry.endedAt?.toISOString() ?? null,
});

// Answers the app's own queries and changes in the browser, so the real parts of the app work
// here without an account. The visitor's timer and the April clean-up list live in this tab.
export function demoBackend() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let own: EntryRow[] = [];
  let wrong = wrongHours;
  let locks: LockRow[] = [];
  let changes: ChangeRow[] = [];
  let count = 0;
  const nextId = () => `demo-${(count += 1)}`;

  function record(before: EntryRow | null, after: EntryRow | null) {
    changes = [
      ...changes,
      {
        id: nextId(),
        entryId: (after ?? before)!.id,
        actorId: "you",
        kind: before ? (after ? "updated" : "deleted") : "created",
        before: before && snapshot(before),
        after: after && snapshot(after),
        at: new Date(),
      },
    ];
  }

  function change(id: string, edit: (entry: EntryRow) => EntryRow | null) {
    const apply = (list: EntryRow[]) =>
      list.flatMap((entry) => {
        if (entry.id !== id) return [entry];
        const after = edit(entry);
        record(entry, after);
        return after ? [after] : [];
      });
    own = apply(own);
    wrong = apply(wrong);
    return { ok: true as const };
  }

  function add(
    entry: Pick<
      EntryRow,
      "projectId" | "description" | "startedAt" | "endedAt"
    >,
  ) {
    const row = {
      ...entry,
      id: nextId(),
      userId: "you",
      checked: false,
      locked: false,
    };
    own = [row, ...own].sort(
      (a, b) => b.startedAt.getTime() - a.startedAt.getTime(),
    );
    record(null, row);
    return row;
  }

  function stop() {
    const running = own.find((entry) => entry.endedAt === null);
    if (running)
      change(running.id, (entry) => ({ ...entry, endedAt: new Date() }));
    return null;
  }

  function cleanup(): CleanupItem[] {
    const problems = findProblems(wrong, new Date(0));
    return wrong
      .filter((entry) => !entry.checked && problems.has(entry.id))
      .map((entry) => ({ ...entry, ...problems.get(entry.id)! }));
  }

  function timer() {
    const work = [...own, ...RECENT].map(({ description, projectId }) => ({
      description,
      projectId,
    }));
    const keys = work.map((item) => `${item.description}|${item.projectId}`);
    return {
      running: own.find((entry) => entry.endedAt === null) ?? null,
      recent: work.filter((_, i) => keys.indexOf(keys[i]!) === i).slice(0, 4),
    };
  }

  function week() {
    const today = localDate(new Date(), timeZone);
    return { monday: mondayOf(today), today, timeZone, entries: own };
  }

  const answers: Record<string, (input: never) => unknown> = {
    "projects.list": () => ({ clients, projects }),
    "members.list": () => people,
    "entries.timer": timer,
    "entries.week": week,
    "entries.start": (input: Inputs["entries"]["start"]) => {
      stop();
      return add({
        description: input.description?.trim() ?? "",
        projectId: input.projectId ?? null,
        startedAt: new Date(),
        endedAt: null,
      });
    },
    "entries.stop": stop,
    "entries.create": (input: Inputs["entries"]["create"]) =>
      add({
        description: input.description.trim(),
        projectId: input.projectId,
        ...toInstants(input, timeZone),
      }),
    "entries.update": ({
      entryId,
      times,
      ...input
    }: Inputs["entries"]["update"]) =>
      change(entryId, (entry) => ({
        ...entry,
        description: input.description?.trim() ?? entry.description,
        projectId:
          input.projectId === undefined ? entry.projectId : input.projectId,
        ...(times &&
          toInstants(times, entry.userId === "you" ? timeZone : ZONE)),
      })),
    "entries.delete": ({ entryId }: Inputs["entries"]["delete"]) =>
      change(entryId, () => null),
    "entries.setChecked": (input: Inputs["entries"]["setChecked"]) => {
      wrong = wrong.map((entry) =>
        entry.id === input.entryId
          ? { ...entry, checked: input.checked }
          : entry,
      );
      return { ok: true };
    },
    "entries.history": ({ entryId }: Inputs["entries"]["history"]) =>
      changes.filter((item) => item.entryId === entryId),
    "admin.cleanup": cleanup,
    "admin.locks": () => locks,
    "admin.lock": (input: Inputs["admin"]["lock"]) => {
      const lock = {
        id: nextId(),
        clientId: input.clientId,
        clientName:
          clients.find((item) => item.id === input.clientId)?.name ?? null,
        startDate: input.from,
        endDate: input.to,
        note: input.note ?? "",
        lockedBy: "you",
        lockedAt: new Date(),
      };
      locks = [lock, ...locks];
      return lock;
    },
    "admin.unlock": ({ lockId }: Inputs["admin"]["unlock"]) => {
      locks = locks.filter((item) => item.id !== lockId);
      return { ok: true };
    },
  };

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            const answer = answers[op.path];
            if (!answer) {
              observer.error(
                TRPCClientError.from(
                  new Error("Nobody can answer on this page. Sign in to ask."),
                ),
              );
              return;
            }
            observer.next({
              result: { type: "data", data: answer(op.input as never) },
            });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  queryClient.setQueryData(trpc.projects.list.queryKey(), {
    clients,
    projects,
  });
  queryClient.setQueryData(trpc.members.list.queryKey(), people);
  queryClient.setQueryData(trpc.entries.timer.queryKey(), timer());
  queryClient.setQueryData(trpc.entries.week.queryKey({}), week());
  queryClient.setQueryData(trpc.admin.cleanup.queryKey(APRIL), cleanup());
  queryClient.setQueryData(trpc.admin.locks.queryKey(), locks);

  const session: SessionData = {
    user: {
      id: "you",
      email: "you@soroi.test",
      name: "You",
      color: "teal",
      pinnedApps: [],
      firstOpen: false,
    },
    workspace: null,
    role: "admin",
    isAdmin: true,
    timeZone,
    workspaces: [],
  };

  return { queryClient, trpcClient, session };
}
