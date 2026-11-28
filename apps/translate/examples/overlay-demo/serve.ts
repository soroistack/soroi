// Serves the demo app on its own origin, so the in-page editor runs cross-origin like on a real staging site.
const root = new URL(".", import.meta.url).pathname;
const port = Number(process.env.PORT ?? 3051);

Bun.serve({
  port,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    // Page addresses without a file extension all get the app, like a single-page app server.
    const page = path === "/" || !/\.[a-z]+$/.test(path);
    const file = Bun.file(`${root}${page ? "index.html" : path.slice(1)}`);
    if (path.includes("..") || !(await file.exists())) {
      return new Response("Not found", { status: 404 });
    }
    return new Response(file);
  },
});

console.log(`Demo shop on http://localhost:${port}`);
