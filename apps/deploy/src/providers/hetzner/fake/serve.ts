import { createServer } from "node:http";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";

// Dev server for the fake API. Run `pnpm hetzner:fake`, then set HETZNER_API_BASE=http://localhost:4010/v1.
const port = Number(process.argv[2] ?? 4010);
const fake = createFakeHetzner();

const server = createServer((incoming, outgoing) => {
  const chunks: Buffer[] = [];
  incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
  incoming.on("end", () => {
    const body = Buffer.concat(chunks);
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
