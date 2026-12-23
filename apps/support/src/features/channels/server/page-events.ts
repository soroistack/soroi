import type { IncomingMessage } from "~/features/channels/server/receive";
import type { MessageAttachment } from "~/features/conversations/server/schema";
import { z } from "zod/v4";

// The webhook events of Pages and Instagram accounts. Only the fields Support reads; Meta adds new ones without notice.
const attachmentSchema = z.object({
  type: z.string(),
  payload: z
    .object({ url: z.string().nullish(), title: z.string().nullish() })
    .nullish(),
});

const eventSchema = z.object({
  sender: z.object({ id: z.string() }),
  timestamp: z.number(),
  message: z
    .object({
      mid: z.string(),
      text: z.string().nullish(),
      is_echo: z.boolean().nullish(),
      is_deleted: z.boolean().nullish(),
      is_unsupported: z.boolean().nullish(),
      attachments: z.array(attachmentSchema).nullish(),
    })
    .nullish(),
  postback: z
    .object({ mid: z.string().nullish(), title: z.string().nullish() })
    .nullish(),
});

const FILE_TYPES: Record<string, MessageAttachment["type"]> = {
  image: "image",
  sticker: "image",
  video: "video",
  audio: "audio",
  file: "file",
};

const SHARED: Record<string, string> = {
  share: "Shared post",
  post: "Shared post",
  ig_post: "Shared post",
  reel: "Shared reel",
  ig_reel: "Shared reel",
  story_mention: "Mention in a story",
};

function isWebLink(url: string) {
  return /^https?:\/\//i.test(url);
}

function readAttachment(
  item: z.infer<typeof attachmentSchema>,
  text: string,
): MessageAttachment[] {
  const url = item.payload?.url ?? undefined;
  const name = item.payload?.title ?? SHARED[item.type];
  const type = FILE_TYPES[item.type];
  if (type && url) return [{ type, url, name }];
  if (url && isWebLink(url))
    // A shared link comes as text and as an attachment.
    return text.includes(url) ? [] : [{ type: "link", url, name }];
  return text ? [] : [{ type: "unsupported" }];
}

export type PageEvent =
  | { type: "message"; message: IncomingMessage }
  | { type: "unsend"; customerRef: string; externalId: string };

/** Reads one messaging event. Null for echoes, reads, reactions and everything else without a customer message. */
export function readPageEvent(value: unknown): PageEvent | null {
  const parsed = eventSchema.safeParse(value);
  if (!parsed.success) return null;
  const { sender, timestamp, message, postback } = parsed.data;
  const base = { customerRef: sender.id, at: new Date(timestamp) };
  if (message?.is_echo) return null;
  if (message?.is_deleted)
    return {
      type: "unsend",
      customerRef: sender.id,
      externalId: message.mid,
    };
  if (message) {
    const body = message.text ?? "";
    const attachments = (message.attachments ?? []).flatMap((item) =>
      readAttachment(item, body),
    );
    if (message.is_unsupported && !body && attachments.length === 0)
      attachments.push({ type: "unsupported" });
    return {
      type: "message",
      message: { ...base, externalId: message.mid, body, attachments },
    };
  }
  // A tap on a button, like Get started.
  if (postback?.title)
    return {
      type: "message",
      message: {
        ...base,
        externalId: postback.mid ?? `postback:${sender.id}:${timestamp}`,
        body: postback.title,
        attachments: [],
      },
    };
  return null;
}
