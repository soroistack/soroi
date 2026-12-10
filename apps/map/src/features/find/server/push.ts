import { env } from "~/platform/env";

// Asks phones for one fresh fix through the Expo push service. The message holds no user data:
// only `{ type: "fix" }`. iOS gets it as a silent push, Android as a data message.
const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";

type Ticket = { status: "ok" | "error"; details?: { error?: string } };

/** Sends the pushes and returns the tokens Expo says are dead, so the caller can forget them. */
export async function sendFixRequests(tokens: string[]): Promise<string[]> {
  if (!tokens.length || env.APP_ENV === "test") return [];
  const messages = tokens.map((to) => ({
    to,
    data: { type: "fix" },
    priority: "high",
    contentAvailable: true,
    // A fix that comes later than this is no longer what the viewer waits for.
    ttl: 120,
  }));
  try {
    const res = await fetch(EXPO_PUSH, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { data?: Ticket[] };
    return (body.data ?? []).flatMap((ticket, i) =>
      ticket.details?.error === "DeviceNotRegistered" ? [tokens[i]!] : [],
    );
  } catch {
    return [];
  }
}
