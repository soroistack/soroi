import { readFile } from "node:fs/promises";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { MAX_EMOJI_SIZE } from "~/features/emojis/emoji-name";
import { emoji } from "~/features/emojis/server/schema";
import { addEmoji } from "~/features/emojis/server/service";
import { filePath } from "~/features/files/server/storage";
import { isAdminRole } from "~/features/members/roles";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// Reads the body up to the limit, so a client without Content-Length cannot fill the memory.
async function readCapped(body: ReadableStream<Uint8Array>, max: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

// One image per request, as the raw body; the name comes in x-emoji-name.
// "Add many" sends each image this way. A zip is unpacked in the browser and never reaches the server.
export async function receiveEmoji(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  const current = await auth.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");
  if (!request.body) return fail(400, "The request has no image.");
  if (Number(request.headers.get("content-length")) > MAX_EMOJI_SIZE)
    return fail(413, "An emoji can be up to 256 KB.");
  const bytes = await readCapped(request.body, MAX_EMOJI_SIZE);
  if (!bytes) return fail(413, "An emoji can be up to 256 KB.");
  let name = "";
  try {
    name = decodeURIComponent(request.headers.get("x-emoji-name") ?? "");
  } catch {
    return fail(400, "The name is broken.");
  }
  try {
    const saved = await addEmoji(
      db,
      {
        userId: user.id,
        workspaceId: current.workspace.id,
        isAdmin: isAdminRole(current.role),
      },
      { name, bytes },
    );
    return Response.json(saved);
  } catch (error) {
    if (error instanceof TRPCError)
      return fail(error.code === "CONFLICT" ? 409 : 400, error.message);
    throw error;
  }
}

const notFound = () => new Response("Not found.", { status: 404 });

// Only people of the emoji's workspace get the image.
// This runs outside a TanStack request, so the session comes from the request itself.
export async function serveEmoji(request: Request, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return notFound();
  const api = auth.withRequest(request);
  const user = await api.user();
  const current = user ? await api.workspaces.current() : null;
  const cookies = api.headers.getSetCookie();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!current) return notFound();
  const [row] = await db.select().from(emoji).where(eq(emoji.id, id));
  if (!row || row.workspaceId !== current.workspace.id) return notFound();
  const bytes = await readFile(filePath(row.id)).catch(() => null);
  if (!bytes) return notFound();
  const headers = new Headers({
    "Content-Type": row.type,
    "Content-Length": String(bytes.length),
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(bytes, { headers });
}
