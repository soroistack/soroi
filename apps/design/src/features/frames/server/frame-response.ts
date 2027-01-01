import { screenDocument } from "~/features/frames/server/frame-document";
import {
  componentsOf,
  getScreen,
  screenAccess,
  shareByToken,
} from "~/features/prototypes/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

// A screen as its own page, for iframes. The CSP sandbox gives the page an opaque origin, also when
// someone opens the URL in a tab, so its scripts never see Design's cookies or pages.
export const FRAME_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'",
  "x-frame-options": "SAMEORIGIN",
  "cache-control": "private, max-age=0, must-revalidate",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

async function boardOf(
  request: Request,
  screenId: string,
  prototypeId: string,
) {
  const token = new URL(request.url).searchParams.get("share");
  if (token) {
    const found = await shareByToken(db, token);
    if (found?.prototype.id === prototypeId) return found.prototype;
  }
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer) return null;
  const found = await screenAccess(db, screenId, {
    userId: viewer.id,
    workspaceId: viewer.workspaceId,
  });
  return found?.prototype ?? null;
}

export async function handleFrameRequest(request: Request, screenId: string) {
  const notFound = new Response("Not found.", {
    status: 404,
    headers: FRAME_HEADERS,
  });
  if (!/^[0-9a-f-]{36}$/.test(screenId)) return notFound;
  if (
    new URL(request.url).searchParams.has("share") &&
    request.headers.get("sec-fetch-dest") === "document"
  )
    return notFound;
  const row = await getScreen(db, screenId);
  const board = row ? await boardOf(request, screenId, row.prototypeId) : null;
  if (!row || !board) return notFound;
  const html = screenDocument({
    title: row.name,
    code: row.code,
    styles: board.styles,
    components: await componentsOf(db, board.id),
  });
  return new Response(html, { headers: FRAME_HEADERS });
}
