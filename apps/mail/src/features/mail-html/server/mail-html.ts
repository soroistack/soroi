import { messageFiles } from "~/features/inbound/server/parse-mail";
import { cleanHtml } from "~/features/mail-html/server/clean-html";
import {
  errorResponse,
  requestMailbox,
} from "~/features/mailbox/server/request-mailbox";
import { getSealed } from "~/features/storage/server/blob-store";
import { rawKey } from "~/features/threads/server/file-message";
import { openFiles, requireMessage } from "~/features/threads/server/service";
import { db } from "~/platform/db";
import { open } from "~/platform/sealed";

const MAX_INLINE = 15 * 1024 * 1024;

/**
 * No script, no form, no request to anywhere. Images come from inside the page, and from the web only
 * after the person asked. allow-same-origin lets the mail page read the height; without allow-scripts
 * nothing in the frame can use it.
 */
export const mailPolicy = (remoteImages: boolean) =>
  [
    "default-src 'none'",
    `img-src data:${remoteImages ? " https:" : ""}`,
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
    "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox",
  ].join("; ");

export function mailDocument(html: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer"><style>
html{color-scheme:light;background:#fff}
body{margin:0;padding:16px;font:15px/1.5 system-ui,sans-serif;color:#1c2333;overflow-wrap:anywhere}
img{max-width:100%;height:auto}
@media(max-width:600px){body{padding:8px}table{max-width:100%!important}table,td{width:auto!important;min-width:0!important}}
</style></head><body>${html}</body></html>`;
}

/** GET /api/mail-html/:id: one HTML mail, cleaned, for the frame in the thread page. */
export async function serveMailHtml(request: Request, id: string) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox) return new Response("Not found", { status: 404, headers });
  try {
    const row = await requireMessage(db, mailbox, id);
    if (!row.html) return new Response("Not found", { status: 404, headers });
    const remoteImages =
      new URL(request.url).searchParams.get("images") === "1";
    const files = openFiles(row);
    const raw = files.some((file) => file.inline)
      ? await getSealed(rawKey(row))
      : null;
    const contents = raw ? await messageFiles(raw) : [];
    let left = MAX_INLINE;
    const clean = cleanHtml(open("mail.message.html", row.id, row.html), {
      remoteImages,
      inline: (contentId) => {
        const index = files.findIndex((file) => file.contentId === contentId);
        const type = files[index]?.type ?? "";
        const bytes = contents[index];
        if (!bytes || !/^image\/(png|jpe?g|gif|webp)$/.test(type)) return null;
        left -= bytes.length;
        return left < 0
          ? null
          : `data:${type};base64,${bytes.toString("base64")}`;
      },
    });
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("content-security-policy", mailPolicy(remoteImages));
    headers.set("x-frame-options", "SAMEORIGIN");
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "no-referrer");
    headers.set("cache-control", "private, no-store");
    // The page reads this number from the document, because it cannot see the headers of a frame.
    const count = `<meta name="blocked-images" content="${clean.blocked}">`;
    return new Response(
      mailDocument(clean.html).replace("</head>", () => `${count}</head>`),
      {
        headers,
      },
    );
  } catch (error) {
    return errorResponse(error, headers);
  }
}
