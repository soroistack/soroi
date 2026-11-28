import { env } from "~/platform/env";
import { sameSecret } from "~/platform/secret-token";

export const INTERNAL_SECRET_HEADER = "x-plaingit-internal";

// Only gitd knows the secret: it makes a new one on each start and strips the header from proxied requests.
// Without a configured secret (CLI mode, plain `vite dev`) every internal call is refused.
export function isInternal(request: Request) {
  const expected = env.PLAINGIT_INTERNAL_SECRET;
  const sent = request.headers.get(INTERNAL_SECRET_HEADER) ?? "";
  return expected.length >= 32 && sameSecret(sent, expected);
}

// Answers an internal call. Everyone else gets the same 404 as a missing page.
export async function internalJson(
  request: Request,
  run: (body: unknown) => Promise<unknown>,
) {
  if (!isInternal(request)) return new Response("Not found", { status: 404 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  return Response.json(await run(body));
}
