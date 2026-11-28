import { eq } from "drizzle-orm";
import { asset } from "~/features/assets/server/schema";
import { getProjectBySlug } from "~/features/projects/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

const MAX_BYTES = 10 * 1024 * 1024;
// No SVG: it can carry scripts, and assets are served from Kata's own origin.
const TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

// POST /api/assets?project=<slug> with the image as the body. Returns the URL to use as `src`.
export async function uploadAsset(request: Request) {
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer?.workspaceId)
    return Response.json({ error: "Sign in to continue." }, { status: 401 });
  const slug = new URL(request.url).searchParams.get("project") ?? "";
  const found = await getProjectBySlug(db, slug, viewer.workspaceId);
  if (!found)
    return Response.json({ error: "Project not found." }, { status: 404 });
  const contentType = (request.headers.get("content-type") ?? "")
    .split(";")[0]!
    .trim();
  if (!TYPES.has(contentType))
    return Response.json(
      { error: "Use a PNG, JPEG, WebP, GIF or AVIF image." },
      { status: 415 },
    );
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES)
    return Response.json(
      { error: "Images can be up to 10 MB." },
      { status: 413 },
    );
  const [row] = await db
    .insert(asset)
    .values({ projectId: found.id, contentType, bytes })
    .returning({ id: asset.id });
  return Response.json({ url: `/api/assets/${row!.id}` });
}

export async function serveAsset(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id))
    return new Response("Not found", { status: 404 });
  const [row] = await db
    .select({ contentType: asset.contentType, bytes: asset.bytes })
    .from(asset)
    .where(eq(asset.id, id));
  if (!row) return new Response("Not found", { status: 404 });
  // Asset ids never change content, so browsers may keep them forever.
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": row.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
