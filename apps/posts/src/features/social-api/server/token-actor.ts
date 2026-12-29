import { SOCIAL_SCOPE } from "~/features/social-api/social-scope";
import { auth } from "~/platform/auth";

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Only the desktop app calls this API, with a `po_` token. The web app uses tRPC.
export async function actorOf(request: Request) {
  const scoped = auth.withRequest(request);
  const session = await scoped.session();
  if (!session || session.session.method !== "token") {
    return json({ error: "Connect to Soroi Posts again." }, 401);
  }
  if (!session.scopes?.includes(SOCIAL_SCOPE)) {
    return json({ error: "This token cannot use Social." }, 403);
  }
  const current = await scoped.workspaces.current();
  if (!current) return json({ error: "Pick a workspace first." }, 403);
  return { userId: session.user.id, workspaceId: current.workspace.id };
}

export type Actor = Exclude<Awaited<ReturnType<typeof actorOf>>, Response>;
