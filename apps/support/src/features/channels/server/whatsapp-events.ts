import type { IncomingMessage } from "~/features/channels/server/receive";
import type { MessageAttachment } from "~/features/conversations/server/schema";
import { z } from "zod/v4";

// The "messages" webhook of WhatsApp numbers. Only the fields Support reads.
const mediaSchema = z.object({
  id: z.string(),
  caption: z.string().nullish(),
  filename: z.string().nullish(),
});
const titleSchema = z.object({ title: z.string() }).nullish();

const messageSchema = z.object({
  // Missing for people who hide their number behind a username. from_user_id identifies everyone.
  from: z.string().nullish(),
  from_user_id: z.string().nullish(),
  group_id: z.string().nullish(),
  id: z.string(),
  timestamp: z.string().regex(/^\d{1,11}$/),
  type: z.string(),
  text: z.object({ body: z.string() }).nullish(),
  image: mediaSchema.nullish(),
  sticker: mediaSchema.nullish(),
  video: mediaSchema.nullish(),
  audio: mediaSchema.nullish(),
  document: mediaSchema.nullish(),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      name: z.string().nullish(),
      address: z.string().nullish(),
    })
    .nullish(),
  contacts: z
    .array(
      z.object({
        name: z.object({ formatted_name: z.string() }).nullish(),
        phones: z.array(z.object({ phone: z.string().nullish() })).nullish(),
      }),
    )
    .nullish(),
  button: z.object({ text: z.string() }).nullish(),
  interactive: z
    .object({ button_reply: titleSchema, list_reply: titleSchema })
    .nullish(),
  revoke: z.object({ original_message_id: z.string() }).nullish(),
  system: z
    .object({
      user_id: z.string().nullish(),
      previous_user_id: z.string().nullish(),
    })
    .nullish(),
});

const statusSchema = z.object({
  id: z.string(),
  status: z.string(),
  errors: z
    .array(z.object({ code: z.number(), title: z.string().nullish() }))
    .nullish(),
});

const valueSchema = z.object({
  metadata: z.object({ phone_number_id: z.string() }),
  contacts: z
    .array(
      z.object({
        profile: z
          .object({
            name: z.string().nullish(),
            username: z.string().nullish(),
          })
          .nullish(),
        wa_id: z.string().nullish(),
        user_id: z.string().nullish(),
      }),
    )
    .nullish(),
  messages: z.array(z.unknown()).nullish(),
  statuses: z.array(z.unknown()).nullish(),
});

export type WhatsAppEvent =
  | { type: "message"; message: IncomingMessage }
  | { type: "unsend"; customerRef: string; externalId: string }
  | { type: "failed"; externalId: string; code: number; title: string }
  | { type: "newId"; from: string; to: string };

const MEDIA = {
  image: "image",
  sticker: "image",
  video: "video",
  audio: "audio",
  document: "file",
} as const;

type Message = z.infer<typeof messageSchema>;

function readContent(item: Message): {
  body: string;
  attachments: MessageAttachment[];
} {
  if (item.type in MEDIA) {
    const type = item.type as keyof typeof MEDIA;
    const media = item[type];
    if (media)
      return {
        body: media.caption ?? "",
        attachments: [
          {
            type: MEDIA[type],
            mediaId: media.id,
            name: media.filename ?? undefined,
          },
        ],
      };
  }
  const text =
    item.text?.body ??
    item.button?.text ??
    item.interactive?.button_reply?.title ??
    item.interactive?.list_reply?.title;
  if (text) return { body: text, attachments: [] };
  if (item.location) {
    const { latitude, longitude, name, address } = item.location;
    return {
      body: "",
      attachments: [
        {
          type: "link",
          url: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`,
          name: ["Location", name, address].filter(Boolean).join(", "),
        },
      ],
    };
  }
  if (item.contacts)
    return {
      body: item.contacts
        .map((contact) =>
          [
            contact.name?.formatted_name,
            ...(contact.phones ?? []).map((phone) => phone.phone),
          ]
            .filter(Boolean)
            .join(", "),
        )
        .join("\n"),
      attachments: [],
    };
  return { body: "", attachments: [{ type: "unsupported" }] };
}

function readMessage(
  value: unknown,
  contacts: z.infer<typeof valueSchema>["contacts"],
): WhatsAppEvent | null {
  const parsed = messageSchema.safeParse(value);
  if (!parsed.success) return null;
  const item = parsed.data;
  if (item.type === "system") {
    const { user_id: to, previous_user_id: from } = item.system ?? {};
    return from && to ? { type: "newId", from, to } : null;
  }
  const customerRef = item.from_user_id ?? item.from;
  if (!customerRef) return null;
  if (item.revoke)
    return {
      type: "unsend",
      customerRef,
      externalId: item.revoke.original_message_id,
    };
  if (item.group_id || item.type === "reaction" || item.type === "edit")
    return null;
  const contact = contacts?.find(
    (entry) =>
      entry.user_id === customerRef || (item.from && entry.wa_id === item.from),
  );
  const username = contact?.profile?.username;
  return {
    type: "message",
    message: {
      customerRef,
      externalId: item.id,
      at: new Date(Number(item.timestamp) * 1000),
      customerName: contact?.profile?.name,
      customerHandle: item.from
        ? `+${item.from}`
        : username
          ? `@${username}`
          : null,
      ...readContent(item),
    },
  };
}

export function readWhatsAppValue(value: unknown) {
  const parsed = valueSchema.safeParse(value);
  if (!parsed.success) return null;
  const { metadata, contacts, messages, statuses } = parsed.data;
  const events: WhatsAppEvent[] = [];
  for (const item of messages ?? []) {
    const event = readMessage(item, contacts);
    if (event) events.push(event);
  }
  for (const item of statuses ?? []) {
    const status = statusSchema.safeParse(item);
    if (!status.success || status.data.status !== "failed") continue;
    const error = status.data.errors?.[0];
    events.push({
      type: "failed",
      externalId: status.data.id,
      code: error?.code ?? 0,
      title: error?.title ?? "",
    });
  }
  return { phoneNumberId: metadata.phone_number_id, events };
}
