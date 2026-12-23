import type { ContentPart } from "~/features/campaigns/content";
import { safeUrl } from "~/features/campaigns/content";

export type EmailSender = {
  fromName: string;
  postalAddress: string;
  accent: string;
};

export type EmailContent = {
  subject: string;
  previewText: string;
  parts: ContentPart[];
};

const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#23211e";
const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Black or white, whichever reads better on the colour. */
function inkOn(accent: string) {
  const [r, g, b] = [1, 3, 5].map((at) =>
    Number.parseInt(accent.slice(at, at + 2), 16),
  );
  return r! * 0.299 + g! * 0.587 + b! * 0.114 > 150 ? "#1b1a18" : "#ffffff";
}

const linkUrl = (value: string) =>
  safeUrl(value, ["https:", "http:", "mailto:"]);

// **bold** and [text](https://...) are the only marks.
function richText(value: string, accent: string) {
  const bold = (part: string) =>
    escapeHtml(part).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  let html = "";
  let at = 0;
  for (const match of value.matchAll(LINK)) {
    const url = linkUrl(match[2]!);
    html += bold(value.slice(at, match.index));
    html += url
      ? `<a href="${escapeHtml(url)}" style="color:${accent};text-decoration:underline">${bold(match[1]!)}</a>`
      : bold(match[1]!);
    at = match.index + match[0].length;
  }
  return (html + bold(value.slice(at))).replaceAll("\n", "<br>");
}

const paragraphs = (value: string) =>
  value
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean);

const row = (html: string, space = 20) =>
  `<tr><td style="padding:0 32px ${space}px">${html}</td></tr>`;

function partHtml(part: ContentPart, accent: string) {
  switch (part.kind) {
    case "heading":
      return part.text.trim()
        ? row(
            `<h1 style="margin:0;font:600 26px/1.25 ${FONT};color:${INK}">${escapeHtml(part.text.trim())}</h1>`,
            14,
          )
        : "";
    case "text":
      return paragraphs(part.text)
        .map((item) =>
          row(
            `<p style="margin:0;font:400 16px/1.6 ${FONT};color:${INK}">${richText(item, accent)}</p>`,
            16,
          ),
        )
        .join("");
    case "image": {
      const url = safeUrl(part.url);
      return url
        ? row(
            `<img src="${escapeHtml(url)}" alt="${escapeHtml(part.alt)}" width="536" style="display:block;width:100%;height:auto;border:0;border-radius:6px">`,
          )
        : "";
    }
    case "button": {
      const url = linkUrl(part.url);
      return part.label.trim()
        ? row(
            `<a href="${escapeHtml(url ?? "#")}" style="display:inline-block;padding:13px 24px;border-radius:6px;background:${accent};color:${inkOn(accent)};font:600 16px/1.25 ${FONT};text-decoration:none">${escapeHtml(part.label.trim())}</a>`,
            24,
          )
        : "";
    }
    case "line":
      return row(
        '<div style="height:1px;background:#e4e0d9;font-size:0">&nbsp;</div>',
        24,
      );
  }
}

function partText(part: ContentPart) {
  switch (part.kind) {
    case "heading":
      return part.text.trim();
    case "text":
      return part.text.trim().replace(LINK, "$1: $2").replaceAll("**", "");
    case "image":
      return part.alt.trim();
    case "button":
      return part.label.trim() && `${part.label.trim()}: ${part.url.trim()}`;
    case "line":
      return "---";
  }
}

/** The whole mail as HTML and plain text. The preview in the editor uses the same function. */
export function renderEmail(
  content: EmailContent,
  sender: EmailSender,
  unsubscribeUrl: string,
) {
  const accent = /^#[0-9a-f]{6}$/i.test(sender.accent)
    ? sender.accent
    : "#1f6f54";
  const footer = [sender.fromName, ...sender.postalAddress.split("\n")]
    .map((item) => item.trim())
    .filter(Boolean);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(content.subject)}</title></head><body style="margin:0;padding:0;background:#f3f1ed"><div style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.previewText)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ed"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px"><tr><td style="padding:28px 32px 24px;font:600 15px/1.4 ${FONT};color:${accent}">${escapeHtml(sender.fromName)}</td></tr>${content.parts.map((part) => partHtml(part, accent)).join("")}<tr><td style="padding:0 0 12px"></td></tr></table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td style="padding:20px 32px;font:400 13px/1.6 ${FONT};color:#6b665e">${footer.map(escapeHtml).join("<br>")}<br><a href="${escapeHtml(unsubscribeUrl)}" style="color:#6b665e;text-decoration:underline">Unsubscribe</a></td></tr></table></td></tr></table></body></html>`;
  const text = [
    ...content.parts.map(partText).filter(Boolean),
    [...footer, `Unsubscribe: ${unsubscribeUrl}`].join("\n"),
  ].join("\n\n");
  return { html, text };
}
