import type { IncomingMessage } from "~/features/channels/server/receive";
import type { MessageAttachment } from "~/features/conversations/server/schema";
import { z } from "zod/v4";

// The webhook events of Pages. Only the fields Support reads; Meta adds new ones without notice.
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

function isWebLink(url: string) {
  return /^https?:\/\//i.test(url);
}

function readAttachment(
  item: z.infer<typeof attachmentSchema>,
  text: string,
): MessageAttachment[] {
  const url = item.payload?.url ?? undefined;
  const name = item.payload?.title ?? undefined;
  const type = FILE_TYPES[item.type];
  if (type && url) return [{ type, url, name }];
  if (url && isWebLink(url))
    // A shared link comes as text and as an attachment.
    return text.includes(url) ? [] : [{ type: "link", url, name }];
  return text ? [] : [{ type: "unsupported" }];
}

/** Reads one messaging event. Null for echoes, reads, reactions and everything else without a customer message. */
export function readPageEvent(value: unknown): IncomingMessage | null {
  const parsed = eventSchema.safeParse(value);
  if (!parsed.success) return null;
  const { sender, timestamp, message, postback } = parsed.data;
  const base = { customerRef: sender.id, at: new Date(timestamp) };
  if (message && !message.is_echo) {
    const body = message.text ?? "";
    return {
      ...base,
      externalId: message.mid,
      body,
      attachments: (message.attachments ?? []).flatMap((item) =>
        readAttachment(item, body),
      ),
    };
  }
  // A tap on a button, like Get started.
  if (postback?.title)
    return {
      ...base,
      externalId: postback.mid ?? `postback:${sender.id}:${timestamp}`,
      body: postback.title,
      attachments: [],
    };
  return null;
}
