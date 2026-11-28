import type { Viewer } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { env } from "~/platform/env";

export async function viewerFromHeaders(
  headers: Headers,
): Promise<Viewer | null> {
  const api = auth.withRequest(new Request(env.GLANCE_URL, { headers }));
  const user = await api.user();
  if (!user) return null;
  const current = await api.workspaces.current();
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? user.email,
    workspaceId: current?.workspace.id ?? null,
    workspaceName: current?.workspace.name ?? null,
  };
}
