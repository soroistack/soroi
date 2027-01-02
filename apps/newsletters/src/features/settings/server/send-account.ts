import type { Actor } from "~/platform/actor";
import { signRelayToken } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { env } from "~/platform/env";

const EVENTS = ["delivered", "bounced", "complained", "suppressed", "failed"];
const refusalSchema = z.object({ message: z.string() });

async function askSend(actor: Actor, body?: unknown) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "send",
    userId: actor.userId,
    workspaceId: actor.workspaceId,
    access: "write",
    connectionId: "soroi-newsletters",
    clientName: "Soroi Newsletters",
  });
  const refuse = (message: string) =>
    new TRPCError({ code: "BAD_REQUEST", message });
  const response = await fetch(`${env.SEND_API_URL}/connect`, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw refuse("Soroi Send does not answer. Try again in a minute.");
  });
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) return answer;
  const refusal = refusalSchema.safeParse(answer);
  throw refuse(
    `Soroi Send says: ${refusal.success ? refusal.data.message : response.status}`,
  );
}

export async function confirmedDomains(actor: Actor) {
  const answer = z
    .object({ domains: z.array(z.string()) })
    .parse(await askSend(actor));
  return answer.domains;
}

export async function connectToSend(actor: Actor) {
  return z.object({ key: z.string(), webhookSecret: z.string() }).parse(
    await askSend(actor, {
      url: `${env.BASE_URL}/api/send/events/${actor.workspaceId}`,
      events: EVENTS,
    }),
  );
}
