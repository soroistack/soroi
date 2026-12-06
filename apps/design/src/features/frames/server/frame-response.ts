import {
  getOption,
  optionAccess,
  shareByToken,
} from "~/features/prototypes/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

// The option's own HTML, for iframes. The CSP sandbox gives the page an opaque origin, also when
// someone opens the URL in a tab, so its scripts never see Design's cookies or pages.
export const FRAME_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'",
  "x-frame-options": "SAMEORIGIN",
  "cache-control": "private, no-cache",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

async function allowed(
  request: Request,
  optionId: string,
  prototypeId: string,
) {
  const token = new URL(request.url).searchParams.get("share");
  if (token) {
    const found = await shareByToken(db, token);
    if (found?.prototype.id === prototypeId) return true;
  }
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer) return false;
  const found = await optionAccess(db, optionId, {
    userId: viewer.id,
    workspaceId: viewer.workspaceId,
  });
  return found !== null;
}

export async function handleFrameRequest(request: Request, optionId: string) {
  const notFound = new Response("Not found.", {
    status: 404,
    headers: FRAME_HEADERS,
  });
  if (!/^[0-9a-f-]{36}$/.test(optionId)) return notFound;
  const row = await getOption(db, optionId);
  if (!row || !(await allowed(request, optionId, row.prototypeId)))
    return notFound;
  return new Response(row.html, { headers: FRAME_HEADERS });
}
