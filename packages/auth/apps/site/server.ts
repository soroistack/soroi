import { normalize, join } from "node:path";

const clientDir = join(import.meta.dir, "dist/client");
const { default: app } = (await import(join(import.meta.dir, "dist/server/server.js"))) as {
  default: { fetch: (request: Request) => Response | Promise<Response> };
};

async function staticFile(pathname: string) {
  if (!/\.[a-z0-9]+$/i.test(pathname)) return null;
  const path = normalize(join(clientDir, decodeURIComponent(pathname)));
  if (!path.startsWith(clientDir)) return null;
  const file = Bun.file(path);
  if (!(await file.exists())) return null;
  const cache = pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600";
  return new Response(file, { headers: { "cache-control": cache } });
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  hostname: process.env.HOST ?? "0.0.0.0",
  async fetch(request) {
    const { pathname } = new URL(request.url);
    return (await staticFile(pathname)) ?? app.fetch(request);
  },
});

console.log(`Listening on ${server.url}`);
