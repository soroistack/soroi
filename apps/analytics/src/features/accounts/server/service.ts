import type { Viewer } from "~/features/accounts/accounts";
import { sendCookies } from "@soroi/auth/tanstack";
import { viewerColor } from "@soroi/suite";
import { auth } from "~/features/accounts/server/auth";
import { siteCounts } from "~/features/sites/server/service";
import { env } from "~/platform/env";

export async function viewerFromHeaders(
  headers: Headers,
): Promise<Viewer | null> {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const user = await api.user();
  // A read can renew the shared session. The new cookie must go out with this response.
  sendCookies(api.headers);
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

/** The person's workspaces with their role, for the workspace switcher. */
export async function workspacesFromHeaders(headers: Headers) {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const rows = await api.workspaces.list();
  sendCookies(api.headers);
  const sites = await siteCounts(rows.map((row) => row.workspace.id));
  return rows.map((row) => ({
    id: row.workspace.id,
    name: row.workspace.name,
    role: row.role,
    itemCount: sites.get(row.workspace.id) ?? 0,
  }));
}

/** The person's colour in the active workspace, for the header avatar. */
export async function colorFromHeaders(headers: Headers, viewer: Viewer) {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const color = await viewerColor(
    api.workspaces,
    viewer.workspaceId,
    viewer.id,
  );
  sendCookies(api.headers);
  return color;
}
