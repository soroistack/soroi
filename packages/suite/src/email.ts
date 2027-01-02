// The one layout of every e-mail that Soroi apps send. An e-mail gives only its text.
// Old Outlook has no flexbox, margins or rounded corners, so the layout is tables with inline styles.

/** Text from people is safe in every field: it is escaped here. */
export type EmailBlock =
  | string
  // Keeps line breaks. `quote` also gets a shaded box.
  | { text: string }
  | { quote: string }
  | { facts: [label: string, value: string][] }
  // Things with a page of their own, like the apps on a server.
  | { list: { label: string; url: string; note: string }[] }
  | { button: string; url: string }
  | { link: string; url: string };

export type SoroiEmail = {
  /** Stands next to the logo and in the footer. Picks the colors. */
  app: keyof typeof THEMES;
  subject: string;
  /** The heading. Default: the subject. Null: no heading. */
  title?: string | null;
  /** The words of the title that get the app's color, like the page or the amount. */
  mark?: string;
  body: EmailBlock[];
};

export type RenderedEmail = { subject: string; html: string; text: string };

const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FG = "color:#121a2b";
const MUTED = "color:#4b5666";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

// The accents are the --accent of each app, as hex: Outlook and Gmail do not know oklch.
const THEMES = {
  Soroi: {
    light: { accent: "#283347", ink: "#f4f9fd", canvas: "#e5f2ff", wash: "#c3e2ff", box: "#eff6fe" },
    dark: { accent: "#d4e0eb", ink: "#060d1a", canvas: "#0a131d", wash: "#233f5b", box: "#213040", sheet: "#15222e" },
  },
  "Soroi Notes": {
    light: { accent: "#1e7546", ink: "#f3fbf5", canvas: "#e5f5ea", wash: "#c2e9ce", box: "#eff8f1" },
    dark: { accent: "#81d39f", ink: "#001d0e", canvas: "#0a160e", wash: "#20462f", box: "#203427", sheet: "#14251a" },
  },
  "Soroi Split": {
    light: { accent: "#007a87", ink: "#eafdff", canvas: "#e0f5f7", wash: "#b4e9ef", box: "#ecf8f9" },
    dark: { accent: "#44d4e2", ink: "#001b1f", canvas: "#051618", wash: "#03464c", box: "#173437", sheet: "#0d2527" },
  },
  "Soroi Support": {
    light: { accent: "#3461ac", ink: "#f3f9ff", canvas: "#e8f1ff", wash: "#c9dfff", box: "#f0f5fe" },
    dark: { accent: "#98bffe", ink: "#0b1628", canvas: "#0c131d", wash: "#2a3d5d", box: "#252f41", sheet: "#18212f" },
  },
  "Soroi Monitor": {
    light: { accent: "#8d5406", ink: "#fffbed", canvas: "#faf1df", wash: "#f9dead", box: "#fcf6ec" },
    dark: { accent: "#f1bf5b", ink: "#291600", canvas: "#19130a", wash: "#553d1a", box: "#3c3122", sheet: "#292014" },
  },
  "Soroi Deploy": {
    light: { accent: "#007d71", ink: "#f5fefc", canvas: "#e1f5f2", wash: "#b6ebe3", box: "#ecf8f6" },
    dark: { accent: "#32f0d1", ink: "#001c1f", canvas: "#051614", wash: "#084741", box: "#193531", sheet: "#0e2522" },
  },
};

type Theme = (typeof THEMES)[keyof typeof THEMES];

// !important, because the light colors and the wide sizes are inline.
const styles = ({ dark }: Theme) => `:root{color-scheme:light dark}
@media (max-width:480px){
.s-side{padding-left:18px!important;padding-right:18px!important}
.s-gap{width:12px!important}
.s-title{font-size:25px!important;line-height:35px!important}
}
@media (prefers-color-scheme:dark){
.s-bg{background:${dark.canvas}!important}
.s-sheet{background:${dark.sheet}!important}
.s-box{background:${dark.box}!important}
.s-fg{color:#e7f0f5!important}
.s-muted{color:#9cadbd!important}
.s-line,.s-btn{background:${dark.accent}!important}
.s-mark{background:${dark.wash}!important;color:${dark.accent}!important;border-color:${dark.accent}!important}
.s-btn-text{color:${dark.ink}!important}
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

// The thread from the logo to the text: a line in the middle of the logo's 31px.
function thread(accent: string, height = "") {
  const empty = "font-size:0;line-height:0";
  return `<td width="14"${height} style="width:14px;${empty}"></td><td class="s-line" width="3"${height} bgcolor="${accent}" style="width:3px;background:${accent};${empty}"></td><td width="14"${height} style="width:14px;${empty}"></td>`;
}

const GAP = '<td class="s-gap" width="18" style="width:18px;font-size:0;line-height:0"></td>';

function paragraph(html: string) {
  return `<p class="s-fg" style="margin:0 0 16px;font-size:16px;line-height:24px;${FG};${FONT};word-break:break-word">${html}</p>`;
}

function paragraphs(value: string) {
  return value
    .trim()
    .split(/\n{2,}/)
    .map((part) => paragraph(escapeHtml(part).replace(/\n/g, "<br>")));
}

function titleHtml(title: string, mark: string | undefined, { light }: Theme) {
  const words = mark ? oneLine(mark) : "";
  const start = words ? title.indexOf(words) : -1;
  if (start < 0) return escapeHtml(title);
  // Keeps short words like apps-fsn-1 on one line.
  const wrap = words.length <= 16 ? "white-space:nowrap;" : "";
  return `${escapeHtml(title.slice(0, start))}<span class="s-mark" style="${wrap}padding:0 6px;background:${light.wash};color:${light.accent};border-bottom:3px solid ${light.accent};border-radius:5px 5px 0 0;-webkit-box-decoration-break:clone;box-decoration-break:clone">${escapeHtml(words)}</span>${escapeHtml(title.slice(start + words.length))}`;
}

// `label` and `value` are HTML.
function rows(items: [label: string, value: string][], { light }: Theme) {
  return `<table ${TABLE} width="100%" style="margin:0 0 20px"><tr><td class="s-box" bgcolor="${light.box}" style="background:${light.box};border-radius:12px;padding:16px 20px 8px"><table ${TABLE}>${items
    .map(
      ([label, value]) =>
        `<tr><td class="s-muted" valign="top" style="padding:0 16px 8px 0;font-size:14px;line-height:20px;${MUTED};${FONT}">${label}</td><td class="s-fg" valign="top" style="padding:0 0 8px;font-size:14px;line-height:20px;font-weight:600;${FG};${FONT};word-break:break-word">${value}</td></tr>`,
    )
    .join("")}</table></td></tr></table>`;
}

function blockHtml(block: EmailBlock, theme: Theme): string {
  const { light } = theme;
  if (typeof block === "string") return paragraph(escapeHtml(oneLine(block)));
  if ("text" in block) return paragraphs(block.text).join("");
  if ("quote" in block)
    return `<table ${TABLE} width="100%" style="margin:0 0 20px"><tr><td class="s-box" bgcolor="${light.box}" style="background:${light.box};border-radius:12px;padding:16px 20px 0">${paragraphs(block.quote).join("")}</td></tr></table>`;
  if ("facts" in block)
    return rows(
      block.facts.map(([label, value]) => [escapeHtml(oneLine(label)), escapeHtml(oneLine(value))]),
      theme,
    );
  if ("list" in block)
    return rows(
      block.list.map(({ label, url, note }) => [
        `<a class="s-fg" href="${escapeHtml(url)}" style="${FG};font-weight:600;text-decoration:underline">${escapeHtml(oneLine(label))}</a>`,
        `<span class="s-muted" style="${MUTED};font-weight:400">${escapeHtml(oneLine(note))}</span>`,
      ]),
      theme,
    );
  const url = escapeHtml(block.url);
  if ("link" in block)
    return paragraph(
      `<a class="s-fg" href="${url}" style="${FG};text-decoration:underline">${escapeHtml(oneLine(block.link))}</a>`,
    );
  return `<table ${TABLE} style="margin:8px 0 16px"><tr><td class="s-btn" bgcolor="${light.accent}" style="background:${light.accent};border-radius:10px;mso-padding-alt:14px 24px"><a class="s-btn-text" href="${url}" style="display:inline-block;padding:14px 24px;font-size:16px;line-height:20px;font-weight:600;color:${light.ink};text-decoration:none;${FONT}">${escapeHtml(oneLine(block.button))}</a></td></tr></table><p class="s-muted" style="margin:0 0 24px;font-size:13px;line-height:20px;${MUTED};${FONT};word-break:break-all">Or open this link: <a class="s-muted" href="${url}" style="${MUTED};text-decoration:underline">${url}</a></p>`;
}

function blockText(block: EmailBlock): string {
  if (typeof block === "string") return oneLine(block);
  if ("text" in block) return block.text.trim();
  if ("quote" in block) return block.quote.trim();
  if ("facts" in block)
    return block.facts
      .map(([label, value]) => `${oneLine(label)}: ${oneLine(value)}`)
      .join("\n");
  if ("list" in block)
    return block.list
      .map(({ label, url, note }) => `${oneLine(label)}: ${oneLine(note)}\n${url}`)
      .join("\n");
  return `${oneLine("link" in block ? block.link : block.button)}:\n${block.url}`;
}

export function renderEmail(email: SoroiEmail): RenderedEmail {
  const theme = THEMES[email.app];
  const { light } = theme;
  const subject = oneLine(email.subject);
  const title = email.title === undefined ? subject : email.title && oneLine(email.title);
  const footer = `Sent by ${email.app}`;
  // The line under the subject in the inbox list.
  const preview = email.body[0] ? escapeHtml(oneLine(blockText(email.body[0])).slice(0, 140)) : "";
  const heading = title
    ? `<h1 class="s-fg s-title" style="margin:0;padding:24px 0 36px;font-size:30px;line-height:42px;font-weight:700;letter-spacing:-0.02em;${FG};${FONT};word-break:break-word">${titleHtml(title, email.mark, theme)}</h1>`
    : '<div style="height:28px;font-size:0;line-height:28px">&nbsp;</div>';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<title>${escapeHtml(subject)}</title>
<style>${styles(theme)}</style>
</head>
<body class="s-bg" bgcolor="${light.canvas}" style="margin:0;padding:0;background:${light.canvas};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${preview}</div>
<table ${TABLE} width="100%" class="s-bg" bgcolor="${light.canvas}" style="background:${light.canvas}"><tr><td align="center" style="padding:36px 12px">
<!--[if mso]><table ${TABLE} width="580"><tr><td><![endif]-->
<table ${TABLE} width="100%" style="max-width:580px">
<tr><td class="s-side" align="left" style="padding:0 32px"><table ${TABLE} width="100%">
<tr><td colspan="3" width="31">${LOGO}</td>${GAP}<td class="s-fg" style="font-size:16px;line-height:24px;font-weight:600;${FG};${FONT}">${escapeHtml(email.app)}</td></tr>
<tr>${thread(light.accent)}${GAP}<td>${heading}</td></tr>
</table></td></tr>
<tr><td class="s-sheet s-side" align="left" bgcolor="#ffffff" style="padding:0 32px;background:#ffffff;border-radius:20px"><table ${TABLE} width="100%"><tr>
<td width="31" valign="top" style="width:31px"><table ${TABLE}><tr>${thread(light.accent, ' height="38"')}</tr></table><table ${TABLE} align="center"><tr><td class="s-line" width="13" height="13" bgcolor="${light.accent}" style="width:13px;height:13px;background:${light.accent};border-radius:7px;font-size:0;line-height:0"></td></tr></table></td>${GAP}
<td valign="top" style="padding:32px 0 16px">
${email.body.map((block) => blockHtml(block, theme)).join("\n")}
</td></tr></table></td></tr>
<tr><td class="s-side" align="left" style="padding:0 32px"><table ${TABLE}><tr><td width="31" style="width:31px;font-size:0;line-height:0"></td>${GAP}<td class="s-muted" style="padding:20px 0 0;font-size:13px;line-height:20px;${MUTED};${FONT}">${escapeHtml(footer)}</td></tr></table></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;

  const text = [...(title ? [title] : []), ...email.body.map(blockText), footer].join("\n\n");
  return { subject, html, text };
}
