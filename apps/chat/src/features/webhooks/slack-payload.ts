// Reads a Slack incoming webhook payload, so tools made for Slack can post to Chat unchanged.
// Chat keeps text, username and icon_url. Blocks and attachments give text only when text is missing.

export type IncomingPost = {
  text: string;
  username: string | null;
  iconUrl: string | null;
};

const ENTITIES: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};
const UUID = /^@[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Turns Slack markup into Chat text: <url|label> becomes "label (url)", <!here> becomes "@here".
 * A <@user-id> of a Chat member stays a mention.
 */
export function slackText(input: string) {
  return input
    .replace(/<([^<>\n]+)>/g, (whole, inner: string) => {
      if (UUID.test(inner)) return whole;
      const [target = "", label] = inner.split("|");
      if (target.startsWith("!")) return `@${label ?? target.slice(1)}`;
      if (target.startsWith("@") || target.startsWith("#"))
        return label ?? target;
      if (/^(https?:|mailto:)/.test(target))
        return label && label !== target ? `${label} (${target})` : target;
      return label ?? target;
    })
    .replace(/&(lt|gt|amp);/g, (entity) => ENTITIES[entity]!);
}

type Block = { text?: { text?: unknown }; fields?: { text?: unknown }[] };
type Attachment = { fallback?: unknown; pretext?: unknown; text?: unknown };

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function blocksText(blocks: unknown) {
  if (!Array.isArray(blocks)) return "";
  return (blocks as Block[])
    .flatMap((block) => [
      str(block?.text?.text),
      ...(Array.isArray(block?.fields)
        ? block.fields.map((field) => str(field?.text))
        : []),
    ])
    .filter(Boolean)
    .join("\n");
}

function attachmentsText(attachments: unknown) {
  if (!Array.isArray(attachments)) return "";
  return (attachments as Attachment[])
    .map((item) =>
      [str(item?.pretext), str(item?.text) || str(item?.fallback)]
        .filter(Boolean)
        .join("\n"),
    )
    .filter(Boolean)
    .join("\n");
}

function httpsUrl(value: unknown) {
  const text = str(value);
  if (!text || text.length > 2000) return null;
  try {
    return new URL(text).protocol === "https:" ? text : null;
  } catch {
    return null;
  }
}

/** The post from a parsed JSON body, or null when it has no text. */
export function readSlackPayload(payload: unknown): IncomingPost | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as Record<string, unknown>;
  const raw =
    str(body.text) ||
    blocksText(body.blocks) ||
    attachmentsText(body.attachments);
  const text = slackText(raw).trim();
  if (!text) return null;
  return {
    text,
    username: str(body.username).slice(0, 80) || null,
    iconUrl: httpsUrl(body.icon_url),
  };
}
