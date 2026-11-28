import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FrameworkAdapter } from "../types.js";

const requests = new WeakMap<object, Request>();

/**
 * Next.js App Router adapter (Next 15+). Works in server actions, route handlers and server components.
 * Server components cannot set cookies, so sign-in and other changes belong in server actions.
 */
export function nextjs(): FrameworkAdapter {
  return {
    async getRequest() {
      const incoming = await headers();
      // One Request per incoming request, so the session is read once and cookie changes stay visible.
      let request = requests.get(incoming);
      if (!request) {
        const host = incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "localhost";
        const protocol = incoming.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
        // Server actions are POST requests with a `next-action` header. Everything else here renders a page.
        request = new Request(`${protocol}://${host}/`, { method: incoming.has("next-action") ? "POST" : "GET", headers: new Headers(incoming) });
        requests.set(incoming, request);
      }
      return request;
    },
    async setCookie(name, value, options) {
      try {
        (await cookies()).set(name, value, { ...options });
        return true;
      } catch {
        // A server component render cannot set cookies. Reads still work; the refresh waits for the next action.
        return false;
      }
    },
    redirect: (to) => redirect(to),
  };
}
