import type { CallPerson } from "~/features/calls/server/schema";
import type { Actor } from "~/platform/actor";
import { signRelayToken } from "@soroi/mcp";
import { appUrl } from "@soroi/suite/urls";
import { env } from "~/platform/env";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type Person = Pick<Actor, "userId" | "workspaceId">;

// Calls Soroi Meet as the person, with the same signed 60-second token Account uses for the apps.
// Meet checks the token and that the person is in the workspace.
async function askMeet<T>(
  person: Person,
  access: "read" | "write",
  path: string,
  body?: unknown,
): Promise<T> {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "meet",
    userId: person.userId,
    workspaceId: person.workspaceId,
    access,
    connectionId: "soroi-chat",
    clientName: "Soroi Chat",
  });
  const response = await fetch(appUrl("meet", SOROI_DOMAIN, path), {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Soroi Meet answered ${response.status}`);
  return (await response.json()) as T;
}

export function createMeetCall(person: Person, title: string) {
  return askMeet<{ id: string; code: string }>(person, "write", "/api/calls", {
    title,
  });
}

export async function peopleInMeetCall(person: Person, meetId: string) {
  const { people } = await askMeet<{ people: CallPerson[] }>(
    person,
    "read",
    `/api/calls/${meetId}`,
  );
  return people;
}
