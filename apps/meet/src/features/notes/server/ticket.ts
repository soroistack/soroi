import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod/v4";
import { env } from "~/platform/env";

// Proof that someone joined a call. Guests have no account, so the browser and a guest's AI
// show this signed text instead. It opens one call, while that person is in it, and nothing else.
const ticketSchema = z.object({
  // "person": the browser of someone in the call. "agent": an AI. Only a person speaks.
  kind: z.enum(["person", "agent"]),
  callId: z.uuid(),
  // The person's LiveKit identity.
  identity: z.string(),
  name: z.string(),
  expiresAt: z.number(),
});

export type Ticket = z.infer<typeof ticketSchema>;

const TICKET_HOURS = 24;

const signatureOf = (body: string) =>
  createHmac("sha256", env.AUTH_SECRET)
    .update(`meet-call-ticket:${body}`)
    .digest();

export function signTicket(
  ticket: Omit<Ticket, "expiresAt">,
  now = Date.now(),
) {
  const body = Buffer.from(
    JSON.stringify({
      ...ticket,
      expiresAt: now + TICKET_HOURS * 3_600_000,
    } satisfies Ticket),
  ).toString("base64url");
  return `${body}.${signatureOf(body).toString("base64url")}`;
}

export function readTicket(text: string, now = Date.now()): Ticket | null {
  const [body, signature] = text.split(".");
  if (!body || !signature) return null;
  const given = Buffer.from(signature, "base64url");
  const wanted = signatureOf(body);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    return null;
  const ticket = ticketSchema.safeParse(
    JSON.parse(Buffer.from(body, "base64url").toString()),
  );
  if (!ticket.success || ticket.data.expiresAt < now) return null;
  return ticket.data;
}
