import { z } from "zod/v4";
import { SOCIAL_SCOPE } from "~/features/social-api/social-scope";
import { pictureOf } from "~/features/social/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const notFound = () => new Response("Not found.", { status: 404 });

// GET /api/social/picture/<id>: the PNG of a post. The web app sends the session cookie, the desktop
// app its token.
export async function getPicture(request: Request, pictureId: string) {
  const id = z.uuid().safeParse(pictureId);
  if (!id.success) return notFound();
  const api = auth.withRequest(request);
  const session = await api.session();
  const allowed =
    session?.session.method !== "token" ||
    session.scopes?.includes(SOCIAL_SCOPE);
  const current = session && allowed ? await api.workspaces.current() : null;
  if (!current) return notFound();
  const data = await pictureOf(db, current.workspace.id, id.data);
  if (!data) return notFound();
  const headers = new Headers({
    "content-type": "image/png",
    "cache-control": "private, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  });
  // A read can renew the shared session. The new cookie goes out with the picture.
  for (const cookie of api.headers.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }
  return new Response(new Uint8Array(data), { headers });
}
