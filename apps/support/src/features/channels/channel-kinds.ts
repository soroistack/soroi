// The places outside Soroi where customers write.
export const CHANNEL_KINDS = ["messenger", "instagram", "whatsapp"] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

export const CHANNEL_NAMES: Record<ChannelKind, string> = {
  messenger: "Messenger",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
};

export function isChannelKind(value: string): value is ChannelKind {
  return (CHANNEL_KINDS as readonly string[]).includes(value);
}

const HOUR = 3_600_000;

// Meta takes free answers for 24 hours after the customer's last message. Its Human Agent
// feature gives people, but not agents, 7 days on Messenger and Instagram.
export function replyWindow(
  kind: ChannelKind,
  lastCustomerMessageAt: Date,
  humanAgent: boolean,
) {
  const start = lastCustomerMessageAt.getTime();
  const agentsUntil = new Date(start + 24 * HOUR);
  return {
    agentsUntil,
    peopleUntil:
      humanAgent && kind !== "whatsapp"
        ? new Date(start + 7 * 24 * HOUR)
        : agentsUntil,
  };
}

export type ReplyWindow = ReturnType<typeof replyWindow>;

export type AttachmentType =
  | "image"
  | "video"
  | "audio"
  | "file"
  | "link"
  | "unsupported";

export const ATTACHMENT_LABELS: Record<AttachmentType, string> = {
  image: "Photo",
  video: "Video",
  audio: "Voice message",
  file: "File",
  link: "Link",
  unsupported: "Message that Soroi cannot show",
};
