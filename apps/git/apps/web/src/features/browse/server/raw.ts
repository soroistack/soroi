import { viewerFromHeaders } from "~/features/accounts/server/service";
import { contentType, rawBlob } from "~/features/browse/server/blob";
import { resolveRefPath } from "~/features/browse/server/refs";
import { findRepo } from "~/features/repos/server/service";

const notFound = () => new Response("Not found", { status: 404 });

// /ns/name/raw/ref/path serves one file as it is in the repo.
export async function serveRaw(
  request: Request,
  ns: string,
  name: string,
  segments: string[],
) {
  const found = await findRepo(
    await viewerFromHeaders(request.headers),
    ns,
    name,
  );
  if (!found) return notFound();
  const resolved = await resolveRefPath(found.repo.dir, segments);
  if (!resolved?.path) return notFound();
  const data = await rawBlob(found.repo.dir, resolved.commit, resolved.path);
  if (!data) return notFound();
  return new Response(new Uint8Array(data), {
    headers: {
      // Repo files are untrusted. The sandbox stops an SVG or HTML file from running scripts on this origin.
      "content-security-policy":
        "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "content-type": contentType(resolved.path, data),
      "cache-control": "private, max-age=60",
      "x-content-type-options": "nosniff",
    },
  });
}
