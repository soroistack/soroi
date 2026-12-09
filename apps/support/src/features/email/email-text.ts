// Pure helpers for e-mail in and out. The server and the tests use them.

export function parseAddress(value: string) {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value);
  const email = (match ? match[2]! : value).trim().toLowerCase();
  const name = match?.[1]?.trim() || null;
  return { name, email };
}

/** "help+k3y@support.soroi.dev" -> { emailName: "help", replyKey: "k3y" }, null for other domains. */
export function inboxAddressParts(address: string, domain: string) {
  const { email } = parseAddress(address);
  const at = email.lastIndexOf("@");
  if (at < 1 || email.slice(at + 1) !== domain.toLowerCase()) return null;
  const local = email.slice(0, at);
  const plus = local.indexOf("+");
  return plus === -1
    ? { emailName: local, replyKey: null }
    : { emailName: local.slice(0, plus), replyKey: local.slice(plus + 1) };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
};

export function htmlToText(html: string) {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(
      /&(amp|lt|gt|quot|#39|nbsp);/g,
      (_, name: string) => ENTITIES[name]!,
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Lines that start the quoted earlier mail in a reply, in the mail apps people use most.
const QUOTE_HEADER =
  /^(On .+|.+\b(wrote|kirjutas|schrieb|a écrit|escribió|написал\(а\)):\s*$|-{2,}\s*Original Message\s*-{2,}|_{10,})/i;

/** The new part of a reply: everything above the quoted earlier e-mail. */
export function stripQuotedReply(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let end = lines.length;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!.trim();
    const joined = `${line} ${lines[index + 1]?.trim() ?? ""}`;
    if (line.startsWith(">")) {
      end = index;
      break;
    }
    if (
      QUOTE_HEADER.test(line) &&
      (/:\s*$/.test(line) || !line.startsWith("On "))
    ) {
      end = index;
      break;
    }
    // Outlook quotes the earlier mail under a From:/Sent: header block.
    if (
      line.startsWith("From: ") &&
      /^(Sent|Date|To): /.test(lines[index + 1]?.trim() ?? "")
    ) {
      end = index;
      break;
    }
    // Gmail wraps a long "On <date>, <name> wrote:" onto two lines.
    if (line.startsWith("On ") && /wrote:\s*$/.test(joined)) {
      end = index;
      break;
    }
  }
  const kept = lines.slice(0, end).join("\n").trim();
  return kept || text.trim();
}

/** A subject for a conversation from its first message. */
export function subjectFrom(body: string) {
  const line = body.trim().split("\n")[0]!.trim();
  if (line.length <= 80) return line || "Question";
  const cut = line.slice(0, 78);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : 78)}...`;
}

export function previewOf(body: string) {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > 160 ? `${flat.slice(0, 157)}...` : flat;
}

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function textToHtml(text: string) {
  return text
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}
