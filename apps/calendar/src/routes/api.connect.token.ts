import { createFileRoute } from "@tanstack/react-router";
import { takeGrant } from "~/features/connect/grants";

async function exchange(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    code?: unknown;
    verifier?: unknown;
  } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const verifier = typeof body?.verifier === "string" ? body.verifier : "";
  const grant =
    code && /^[\w-]{43,128}$/.test(verifier) ? takeGrant(code, verifier) : null;
  if (!grant) {
    return Response.json(
      { error: "This sign-in expired. Start again in the app." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(grant, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/connect/token")({
  server: { handlers: { POST: ({ request }) => exchange(request) } },
});
