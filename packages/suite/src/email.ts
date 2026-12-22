// The one layout of every e-mail that Soroi apps send. An e-mail gives only its text.
// Old Outlook has no flexbox, margins or rounded corners, so the layout is tables with inline styles.

/** Text from people is safe in every field: it is escaped here. */
export type EmailBlock =
  | string
  // Keeps line breaks. `quote` also gets a shaded box.
  | { text: string }
  | { quote: string }
  | { facts: [label: string, value: string][] }
  | { button: string; url: string }
  | { link: string; url: string };

export type SoroiEmail = {
  /** Stands next to the logo and in the footer, like "Soroi Notes". */
  app: string;
  subject: string;
  /** The heading. Default: the subject. Null: no heading. */
  title?: string | null;
  body: EmailBlock[];
};

export type RenderedEmail = { subject: string; html: string; text: string };

const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FG = "color:#121a2b";
const MUTED = "color:#4b5666";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

// !important, because the light colors are inline.
const DARK = `@media (prefers-color-scheme:dark){
.s-bg{background:#0a1120!important}
.s-fg{color:#e7f0f5!important}
.s-muted{color:#9cadbd!important}
.s-box{background:#151e2f!important}
.s-btn{background:#d4dfeb!important}
.s-btn-text{color:#0a111f!important}
}`;

const LOGO_ROWS = [
  ["#f0884a", "#4fd8c4", "#d9a94a"],
  ["#a89af0", "#7cc4ec", "#9aa5f4"],
  ["#f07a4f", "#3a4258", "#3a4258"],
];

// logos/soroi.svg drawn with table cells: mail apps block pictures from strangers and show no SVG.
const LOGO = `<table ${TABLE} aria-hidden="true"><tr><td bgcolor="#161b2b" style="background:#161b2b;border-radius:7px;padding:4px"><table role="presentation" cellpadding="0" cellspacing="2" border="0" style="border-collapse:separate">${LOGO_ROWS.map(
  (row) =>
    `<tr>${row
      .map(
        (color) =>
          `<td width="5" height="5" bgcolor="${color}" style="width:5px;height:5px;background:${color};border-radius:1.5px;font-size:1px;line-height:5px;mso-line-height-rule:exactly">&nbsp;</td>`,
      )
      .join("")}</tr>`,
).join("")}</table></td></tr></table>`;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

// A line break in a name would let it pass for a line of ours in the plain text.
function oneLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function paragraph(html: string) {
  return `<p class="s-fg" style="margin:0 0 16px;font-size:16px;line-height:24px;${FG};${FONT};word-break:break-word">${html}</p>`;
}

function paragraphs(value: string) {
  return value
    .trim()
    .split(/\n{2,}/)
    .map((part) => paragraph(escapeHtml(part).replace(/\n/g, "<br>")));
}

function blockHtml(block: EmailBlock): string {
  if (typeof block === "string") return paragraph(escapeHtml(oneLine(block)));
  if ("text" in block) return paragraphs(block.text).join("");
  if ("quote" in block)
    return `<table ${TABLE} width="100%" style="margin:0 0 16px"><tr><td class="s-box" bgcolor="#e9eff6" style="background:#e9eff6;border-radius:10px;padding:16px 20px 0">${paragraphs(block.quote).join("")}</td></tr></table>`;
  if ("facts" in block)
    return `<table ${TABLE} style="margin:0 0 16px">${block.facts
      .map(
        ([label, value]) =>
          `<tr><td class="s-muted" valign="top" style="padding:0 16px 8px 0;font-size:14px;line-height:20px;${MUTED};${FONT}">${escapeHtml(oneLine(label))}</td><td class="s-fg" valign="top" style="padding:0 0 8px;font-size:14px;line-height:20px;${FG};${FONT};word-break:break-word">${escapeHtml(oneLine(value))}</td></tr>`,
      )
      .join("")}</table>`;
  const url = escapeHtml(block.url);
  if ("link" in block)
    return paragraph(
      `<a class="s-fg" href="${url}" style="${FG};text-decoration:underline">${escapeHtml(oneLine(block.link))}</a>`,
    );
  return `<table ${TABLE} style="margin:8px 0 16px"><tr><td class="s-btn" bgcolor="#283347" style="background:#283347;border-radius:10px;mso-padding-alt:12px 20px"><a class="s-btn-text" href="${url}" style="display:inline-block;padding:12px 20px;font-size:16px;line-height:20px;font-weight:600;color:#f5f9ff;text-decoration:none;${FONT}">${escapeHtml(oneLine(block.button))}</a></td></tr></table><p class="s-muted" style="margin:0 0 24px;font-size:13px;line-height:20px;${MUTED};${FONT};word-break:break-all">Or open this link: <a class="s-muted" href="${url}" style="${MUTED};text-decoration:underline">${url}</a></p>`;
}

function blockText(block: EmailBlock): string {
  if (typeof block === "string") return oneLine(block);
  if ("text" in block) return block.text.trim();
  if ("quote" in block) return block.quote.trim();
  if ("facts" in block)
    return block.facts
      .map(([label, value]) => `${oneLine(label)}: ${oneLine(value)}`)
      .join("\n");
  return `${oneLine("link" in block ? block.link : block.button)}:\n${block.url}`;
}

export function renderEmail(email: SoroiEmail): RenderedEmail {
  const subject = oneLine(email.subject);
  const title = email.title === undefined ? subject : email.title && oneLine(email.title);
  const app = escapeHtml(email.app);
  const footer = `Sent by ${email.app}`;
  // The line under the subject in the inbox list.
  const preview = email.body[0] ? escapeHtml(oneLine(blockText(email.body[0])).slice(0, 140)) : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<title>${escapeHtml(subject)}</title>
<style>:root{color-scheme:light dark}
${DARK}</style>
</head>
<body class="s-bg" bgcolor="#ffffff" style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${preview}</div>
<table ${TABLE} width="100%" class="s-bg" bgcolor="#ffffff" style="background:#ffffff"><tr><td align="center" style="padding:32px 24px">
<!--[if mso]><table ${TABLE} width="520"><tr><td><![endif]-->
<table ${TABLE} width="100%" style="max-width:520px"><tr><td align="left">
<table ${TABLE} style="margin:0 0 32px"><tr><td>${LOGO}</td><td class="s-fg" style="padding:0 0 0 12px;font-size:16px;line-height:24px;font-weight:600;${FG};${FONT}">${app}</td></tr></table>
${title ? `<h1 class="s-fg" style="margin:0 0 16px;font-size:22px;line-height:30px;font-weight:600;${FG};${FONT};word-break:break-word">${escapeHtml(title)}</h1>\n` : ""}${email.body.map(blockHtml).join("\n")}
<p class="s-muted" style="margin:32px 0 0;font-size:13px;line-height:20px;${MUTED};${FONT}">${escapeHtml(footer)}</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;

  const text = [...(title ? [title] : []), ...email.body.map(blockText), footer].join("\n\n");
  return { subject, html, text };
}
