import { markAppOpened, readFirstOpen, readPinnedApps } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import { openIssueCounts } from "~/features/issues/server/service";
import { workspaceMembers } from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Server functions for route beforeLoad and the shell. They live outside server/ because routes and
// components import them; their bodies run on the server only.

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const user = await auth.user();
  if (!user) {
    return {
      viewer: null,
      workspace: null,
      workspaces: [],
      baseUrl: env.BASE_URL,
    };
  }
  const [current, all] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  const [members, openIssues, pinnedApps, firstOpen] = await Promise.all([
    current ? workspaceMembers(current.workspace.id) : [],
    openIssueCounts(all.map((w) => w.workspace.id)),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "issues"),
  ]);
  return {
    viewer: {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      color: members.find((member) => member.id === user.id)?.color ?? null,
      pinnedApps,
      firstOpen,
    },
    workspace: current
      ? {
          id: current.workspace.id,
          name: current.workspace.name,
          role: current.role,
        }
      : null,
    workspaces: all.map((w) => ({
      id: w.workspace.id,
      name: w.workspace.name,
      role: w.role,
      itemCount: openIssues.get(w.workspace.id) ?? 0,
    })),
    baseUrl: env.BASE_URL,
  };
});

// The root beforeLoad runs on every navigation, also when only a search param changes.
// The cache stops a server call for each typed letter in the board search.
// It stays for the whole visit: Settings invalidates it after a change, and a workspace switch
// reloads the page.
export const shellQuery = {
  queryKey: ["shell"],
  queryFn: () => getShell(),
  staleTime: Infinity,
  gcTime: Infinity,
};

type Shell = Awaited<ReturnType<typeof getShell>>;

export type SignedInShell = Shell & {
  viewer: NonNullable<Shell["viewer"]>;
  workspace: NonNullable<Shell["workspace"]>;
};

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ workspaceId: z.uuid() }))
  .handler(({ data }) =>
    auth.workspaces.switch({ workspaceId: data.workspaceId }),
  );

// The switcher opens the board afterwards: issues of the old workspace are not in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "issues");
  },
);
