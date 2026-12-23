import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Test-only: Soroi Send as Campaigns sees it, with its rules for idempotency keys. `sent` holds
 * one address per e-mail that went out. An e-mail waits in the queue until `flush`.
 */
export async function startFakeSend() {
  const calls = new Map<string, { body: string; to: string; state: string }>();
  const fake = {
    sent: [] as string[],
    posts: 0,
    // Runs after Send took an e-mail and before it answers. False: the answer never comes.
    beforeAnswer: async (_to: string, _isNew: boolean): Promise<boolean> =>
      true,
    // Answers every post with this instead, like { status: 429, message: "..." }.
    refuse: null as { status: number; message: string } | null,
    holdQueue: false,
    flush() {
      for (const mail of calls.values()) {
        if (mail.state !== "queued") continue;
        mail.state = "sent";
        fake.sent.push(mail.to);
      }
    },
    url: "",
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const answer = (status: number, value: unknown) => {
      response.writeHead(status, {
        "content-type": "application/json",
        "retry-after": "1",
      });
      response.end(JSON.stringify(value));
    };
    const key = request.headers["idempotency-key"] as string;
    const known = calls.get(key);
    if (request.url === "/emails/cancel") {
      if (!known) calls.set(key, { body: "", to: "", state: "canceled" });
      else if (known.state === "queued") known.state = "canceled";
      return answer(200, { canceled: calls.get(key)!.state === "canceled" });
    }
    fake.posts++;
    if (fake.refuse) return answer(fake.refuse.status, fake.refuse);
    if (known && known.body !== body) return answer(409, { message: "Used." });
    const { to } = JSON.parse(body) as { to: string };
    if (!known) calls.set(key, { body, to, state: "queued" });
    if (!fake.holdQueue) fake.flush();
    if (await fake.beforeAnswer(to, !known)) answer(200, { id: key });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

export type FakeSend = Awaited<ReturnType<typeof startFakeSend>>;
