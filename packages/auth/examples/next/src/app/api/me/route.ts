import { auth } from "@/auth";

export async function GET(request: Request) {
  const session = await auth.withRequest(request).session();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });
  return Response.json(session);
}
