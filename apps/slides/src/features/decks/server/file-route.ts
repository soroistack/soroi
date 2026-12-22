import { defineHandler } from "nitro/h3";
import { getImage } from "~/features/decks/server/service";
import { db } from "~/platform/db";

// Pictures uploaded to a deck, at /files/<deck id>/<file id>. The random file id is the key,
// so no login is checked: shared decks show their pictures too.
// A plain Nitro route, not a TanStack one: in dev, Nitro hands image requests to Vite's
// static files unless an explicit Nitro route matches, so <img> tags would get a 404.
export default defineHandler(async (event) => {
  const deckId = event.context.params?.deckId ?? "";
  const fileId = event.context.params?.fileId ?? "";
  if (!/^[\da-f-]{36}$/.test(deckId))
    return new Response(null, { status: 404 });
  const found = await getImage(db, deckId, fileId);
  if (!found) return new Response(null, { status: 404 });
  const base64 = found.dataUrl.slice(found.dataUrl.indexOf(",") + 1);
  return new Response(Buffer.from(base64, "base64"), {
    headers: {
      "Content-Type": found.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
});
