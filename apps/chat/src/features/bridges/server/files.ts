import { and, eq, isNull } from "drizzle-orm";
import { adapterOf } from "~/features/bridges/server/adapters";
import {
  bridge,
  bridgeBot,
  bridgeMessage,
} from "~/features/bridges/server/schema";
import { safeEqual, sign } from "~/features/bridges/server/secrets";
import { openProfilePhoto } from "~/features/bridges/server/telegram";
import { isImageType } from "~/features/files/file-kind";
import { attachment } from "~/features/files/server/schema";
import { fileResponse } from "~/features/files/server/serve";
import { message } from "~/features/messages/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const ID = /^[0-9a-f-]{36}$/;
const notFound = () => new Response("Not found.", { status: 404 });

const keyOf = (linkId: string, fileId: string) =>
  sign(`file:${linkId}:${fileId}`);

/** The address of a Chat file for people outside. It works while the channel is linked. */
export function sharedFileUrl(linkId: string, fileId: string) {
  return `${env.BASE_URL}/api/shared-files/${linkId}/${fileId}/${keyOf(linkId, fileId)}`;
}

/** GET /api/shared-files/:linkId/:fileId/:key, without a login. */
export async function serveSharedFile(
  linkId: string,
  fileId: string,
  key: string,
) {
  if (!ID.test(linkId) || !ID.test(fileId)) return notFound();
  if (!safeEqual(key, keyOf(linkId, fileId))) return notFound();
  const [row] = await db
    .select({ file: attachment })
    .from(attachment)
    .innerJoin(bridge, eq(bridge.channelId, attachment.channelId))
    .innerJoin(message, eq(message.id, attachment.messageId))
    .where(
      and(
        eq(attachment.id, fileId),
        eq(bridge.id, linkId),
        isNull(message.deletedAt),
      ),
    );
  if (!row) return notFound();
  const response = await fileResponse(row.file);
  // Short, so the address soon stops working after the channel is disconnected.
  response.headers.set("Cache-Control", "private, max-age=300");
  return response;
}

// A read can renew the shared session. The new cookie goes out with the file.
async function currentWorkspace(request: Request) {
  const api = auth.withRequest(request);
  const user = await api.user();
  const current = user ? await api.workspaces.current() : null;
  return {
    workspaceId: current?.workspace.id ?? null,
    cookies: api.headers.getSetCookie(),
  };
}

function withCookies(response: Response, cookies: string[]) {
  for (const cookie of cookies) response.headers.append("set-cookie", cookie);
  return response;
}

/** GET /api/bridges/files/:id/:index, a file of an outside message, for people of the workspace. */
export async function serveOutsideFile(
  request: Request,
  id: string,
  index: string,
) {
  const { workspaceId, cookies } = await currentWorkspace(request);
  if (!workspaceId) return new Response("Sign in first.", { status: 401 });
  if (!ID.test(id)) return notFound();
  const [row] = await db
    .select({ link: bridge, bot: bridgeBot, mapping: bridgeMessage })
    .from(bridgeMessage)
    .innerJoin(bridge, eq(bridge.id, bridgeMessage.bridgeId))
    .innerJoin(bridgeBot, eq(bridgeBot.id, bridge.botId))
    .innerJoin(message, eq(message.id, bridgeMessage.messageId))
    .where(
      and(
        eq(bridgeMessage.id, id),
        eq(bridge.workspaceId, workspaceId),
        isNull(message.deletedAt),
      ),
    );
  const file = row?.mapping.files[Number(index)];
  if (!row || !file) return notFound();
  let response = await adapterOf(row.bot.service).openFile(
    row,
    file,
    row.mapping,
  );
  if (response?.status === 302) {
    if (!request.headers.has("authorization"))
      return withCookies(response, cookies);
    // The phone app sends its token. A redirect could carry it to the other service.
    response = await fetch(response.headers.get("location")!);
  }
  if (!response?.ok) return notFound();
  const image = isImageType(file.type);
  return withCookies(
    new Response(response.body, {
      headers: {
        "Content-Type": image ? file.type : "application/octet-stream",
        "Content-Disposition": `${image ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Cache-Control": "private, max-age=3600",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    }),
    cookies,
  );
}

/** GET /api/bridges/avatars/:botId/:userId, the photo of a Telegram person. */
export async function servePersonPhoto(
  request: Request,
  botId: string,
  userId: string,
) {
  const { workspaceId, cookies } = await currentWorkspace(request);
  if (!workspaceId) return new Response("Sign in first.", { status: 401 });
  if (!ID.test(botId) || !/^\d{1,20}$/.test(userId)) return notFound();
  const [bot] = await db
    .select()
    .from(bridgeBot)
    .where(
      and(
        eq(bridgeBot.id, botId),
        eq(bridgeBot.workspaceId, workspaceId),
        eq(bridgeBot.service, "telegram"),
      ),
    );
  const photo = bot && (await openProfilePhoto(bot, userId));
  if (!photo) return notFound();
  return withCookies(
    new Response(photo.body, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=86400",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    }),
    cookies,
  );
}
