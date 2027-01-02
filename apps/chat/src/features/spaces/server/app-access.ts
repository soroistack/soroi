import type { auth } from "~/platform/auth";

type Api = Pick<typeof auth, "session"> & {
  workspaces: Pick<(typeof auth)["workspaces"], "current" | "list">;
};

export type Access = {
  session: { method: string; workspaceId: string | null };
};

export function opensAllSpaces({ session }: Access) {
  return session.method === "token" && !session.workspaceId;
}

export async function openWorkspace(api: Api, workspaceId: string) {
  const signedIn = await api.session();
  if (!signedIn) return null;
  const open = opensAllSpaces(signedIn)
    ? await api.workspaces.list()
    : [await api.workspaces.current()];
  return open.find((row) => row?.workspace.id === workspaceId) ?? null;
}
