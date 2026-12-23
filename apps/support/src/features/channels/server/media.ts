import { and, eq } from "drizzle-orm";
import { message } from "~/features/conversations/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// The hosts where Meta keeps the files of messages.
const MEDIA_HOSTS = ["fbcdn.net", "fbsbx.com", "cdninstagram.com"];
const MAX_REDIRECTS = 3;

// Only these open in the browser. Everything else downloads, so a file cannot run a script here.
const INLINE =
  /^(image\/(jpeg|png|gif|webp)|video\/(mp4|webm|quicktime|3gpp)|audio\/(mpeg|mp4|aac|ogg|amr|wav|x-wav))$/;

function isMetaFile(url: URL) {
  if (env.META_FAKE_URL && url.origin === new URL(env.META_FAKE_URL).origin)
    return true;
  return (
    url.protocol === "https:" &&
    MEDIA_HOSTS.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    )
  );
}

async function fetchFile(address: string, headers: Headers) {
  let url = new URL(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isMetaFile(url)) return null;
    const response = await fetch(url, { headers, redirect: "manual" });
    const next = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !next)
      return response;
    url = new URL(next, url);
  }
  return null;
}

/** Passes a customer's photo or file from Meta to a member of the workspace. Soroi keeps no copy. */
export async function serveMedia(
  request: Request,
  messageId: string,
  index: string,
) {
  const api = auth.withRequest(request);
  const current = (await api.user()) ? await api.workspaces.current() : null;
  if (!current) return new Response("Sign in first.", { status: 401 });
  const missing = () =>
    new Response("The file is not at Meta any more.", { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(messageId)) return missing();
  const [row] = await db
    .select({ attachments: message.attachments })
    .from(message)
    .where(
      and(
        eq(message.id, messageId),
        eq(message.workspaceId, current.workspace.id),
      ),
    );
  const item = row?.attachments[Number(index)];
  if (!item?.url || item.type === "link") return missing();

  const headers = new Headers();
  // Players ask for parts of a video.
  const range = request.headers.get("range");
  if (range) headers.set("range", range);
  let file: Response | null;
  try {
    file = await fetchFile(item.url, headers);
  } catch (error) {
    console.error("A file did not load from Meta", error);
    file = null;
  }
  if (!file?.ok) return missing();

  const type = file.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  const answer = new Headers({
    "content-type": INLINE.test(type) ? type : "application/octet-stream",
    "x-content-type-options": "nosniff",
    "cache-control": "private, max-age=3600",
  });
  if (!INLINE.test(type))
    answer.set(
      "content-disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(item.name ?? "file")}`,
    );
  // fetch unpacks a compressed body, so the length fits only without an encoding.
  if (!file.headers.get("content-encoding"))
    for (const name of ["content-length", "content-range", "accept-ranges"]) {
      const value = file.headers.get(name);
      if (value) answer.set(name, value);
    }
  return new Response(file.body, { status: file.status, headers: answer });
}
