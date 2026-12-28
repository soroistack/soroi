import { eq } from "drizzle-orm";
import { auth } from "~/features/accounts/server/auth";
import { IMAGE_TYPES } from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Only members of the file's workspace get a file. Everyone else gets the answer of a missing file.
// This runs outside a TanStack request, so the session comes from the request itself.
export async function serveFile(request: Request, id: string) {
  const api = auth.withRequest(request);
  const user = await api.user();
  const workspaces = user ? await api.workspaces.list() : [];
  // A renewed session cookie must go out with the response.
  const headers = new Headers(api.headers);
  const notFound = () => new Response("Not found", { status: 404, headers });
  if (workspaces.length === 0 || !UUID.test(id)) return notFound();

  const [found] = await db.select().from(file).where(eq(file.id, id));
  if (!found || !workspaces.some((w) => w.workspace.id === found.workspaceId))
    return notFound();

  // Only images open in the browser. Any other type could run as a page of this site.
  if (IMAGE_TYPES.includes(found.mime)) {
    headers.set("content-type", found.mime);
  } else {
    headers.set("content-type", "application/octet-stream");
    headers.set("content-disposition", "attachment");
  }
  headers.set("content-length", String(found.size));
  // A file never changes after upload.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  return new Response(new Uint8Array(found.bytes), { headers });
}
