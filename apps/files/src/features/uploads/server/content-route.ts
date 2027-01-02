import { defineHandler } from "nitro/h3";
import { serveContent } from "~/features/uploads/server/content";

// A plain Nitro route, not a TanStack one: in dev, Nitro hands <img> and <video> requests to
// Vite's static files unless an explicit Nitro route matches.
export default defineHandler(async (event) => {
  const response = await serveContent(
    event.req,
    event.context.params?.id ?? "",
  );
  const policy = response.headers.get("content-security-policy");
  if (policy) event.res.headers.set("content-security-policy", policy);
  return response;
});
