import { relayClaimsFromRequest } from "@soroi/mcp";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { z } from "zod/v4";
import {
  chatCallPeople,
  createChatCall,
} from "~/features/calls/server/service";
import { memberRole } from "~/features/members/server/members";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const newCall = z.object({ title: z.string().trim().min(1).max(120) });

const refuse = (status: number, error: string) =>
  Response.json({ error }, { status });

// Soroi Chat calls these for a person, with the same signed 60-second token as Account's MCP calls.
// The person must still be a member of the workspace in the token. A call in a personal chat has no workspace.
async function callerOf(request: Request) {
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "meet");
  if (!claims) return null;
  if (claims.workspaceId === PERSONAL_SPACE)
    return claims.connectionId === "soroi-chat" ? claims : null;
  const role = await memberRole(db, claims.workspaceId, claims.userId);
  return role ? claims : null;
}

export async function handleCreateCall(request: Request) {
  const caller = await callerOf(request);
  if (!caller) return refuse(401, "Not signed in.");
  if (caller.access !== "write") return refuse(403, "Read access only.");
  const input = newCall.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuse(400, "A call needs a title.");
  const row = await createChatCall(db, caller, input.data.title);
  return Response.json({ id: row.id, code: row.code }, { status: 201 });
}

export async function handleCallPeople(request: Request, id: string) {
  const caller = await callerOf(request);
  if (!caller) return refuse(401, "Not signed in.");
  if (!z.uuid().safeParse(id).success) return refuse(404, "No such call.");
  try {
    const people = await chatCallPeople(db, caller, id);
    return people ? Response.json({ people }) : refuse(404, "No such call.");
  } catch (error) {
    console.warn("Could not read who is in a call", error);
    return refuse(503, "The media server did not answer.");
  }
}
