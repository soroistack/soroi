import { createServer } from "node:http";
import { z } from "zod/v4";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";

// Dev server for the fake API. Run `pnpm hetzner:fake`, then set HETZNER_API_BASE=http://localhost:4010/v1.
const port = Number(process.argv[2] ?? 4010);
// The fake forgets its state on restart, but the database keeps mirror rows by Hetzner ID.
// A new ID range per run stops new resources from taking the IDs of old rows.
const fake = createFakeHetzner({ firstId: Math.floor(Date.now() / 1000) });

const stockChange = z.object({
  serverType: z.string(),
  location: z.string(),
  available: z.boolean(),
});

// Dev only, not in the Hetzner API: POST /_fake/stock {"serverType":"cx33","location":"hel1","available":true}.
function changeStock(body: Buffer) {
  const parsed = stockChange.safeParse(JSON.parse(body.toString() || "{}"));
  if (!parsed.success) return { status: 400, body: parsed.error.message };
  const { serverType, location, available } = parsed.data;
  fake.setServerTypeStock(serverType, location, available);
  return {
    status: 200,
    body: `${serverType} in ${location}: ${available ? "in stock" : "out of stock"}`,
  };
}

const server = createServer((incoming, outgoing) => {
  const chunks: Buffer[] = [];
  incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
  incoming.on("end", () => {
    const body = Buffer.concat(chunks);
    if (incoming.method === "POST" && incoming.url === "/_fake/stock") {
      try {
        const reply = changeStock(body);
        outgoing.writeHead(reply.status, { "Content-Type": "text/plain" });
        outgoing.end(reply.body);
      } catch (error) {
        outgoing.writeHead(400, { "Content-Type": "text/plain" });
        outgoing.end(String(error));
      }
      return;
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (typeof value === "string") headers.set(name, value);
    }
    const request = new Request(
      `http://localhost:${port}${incoming.url ?? "/"}`,
      {
        method: incoming.method,
        headers,
        body: body.length > 0 ? body : undefined,
      },
    );
    fake
      .handle(request)
      .then(async (response) => {
        outgoing.writeHead(
          response.status,
          Object.fromEntries(response.headers),
        );
        outgoing.end(Buffer.from(await response.arrayBuffer()));
      })
      .catch((error: unknown) => {
        outgoing.writeHead(500, { "Content-Type": "application/json" });
        outgoing.end(
          JSON.stringify({
            error: {
              code: "server_error",
              message: String(error),
              details: null,
            },
          }),
        );
      });
  });
});

server.listen(port, () => {
  console.log(`Fake Hetzner API on http://localhost:${port}/v1`);
});
