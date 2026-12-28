import type { Dialect } from "~/features/bridges/render-message";

// Escaping these three also stops <!channel> and <@user>, the only ways to ping someone.
const escapeSlack = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const slackMrkdwn: Dialect = {
  limit: 3900,
  escape: escapeSlack,
  marks: {
    bold: (inner) => `*${inner}*`,
    italic: (inner) => `_${inner}_`,
    strike: (inner) => `~${inner}~`,
  },
  code: (text) => `\`${escapeSlack(text)}\``,
  // Slack has no languages for code blocks.
  codeBlock: (text) => `\`\`\`\n${escapeSlack(text)}\n\`\`\``,
  link: (href, label) => {
    const target = escapeSlack(href).replaceAll("|", "%7C");
    return label === escapeSlack(href)
      ? `<${target}>`
      : `<${target}|${label.replaceAll("|", " ")}>`;
  },
  quote: (lines) => lines.map((line) => `> ${line}`).join("\n"),
  bullet: "•",
};

const unescape = (text: string) =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

/** The Slack user ids a text names, to look up their names first. */
export function slackUserIds(text: string) {
  return [
    ...new Set(
      [...text.matchAll(/<@(\w+)(?:\|[^>]*)?>/g)].map((match) => match[1]!),
    ),
  ];
}

/** Slack's mrkdwn as a Chat message. Code keeps its marks. */
export function fromSlack(text: string, users: Map<string, string>) {
  return text
    .split(/(`{3}[\s\S]*?`{3}|`[^`\n]+`)/)
    .map((part, index) => {
      if (index % 2 === 0) return convert(part, users);
      const code = unescape(
        part.replace(
          /<([^<>|]+)(?:\|([^<>]*))?>/g,
          (_all, target: string, label?: string) => label ?? target,
        ),
      );
      return code.startsWith("```")
        ? `\`\`\`\n${code.slice(3, -3).replace(/^\n|\n$/g, "")}\n\`\`\``
        : code;
    })
    .join("");
}

function convert(text: string, users: Map<string, string>) {
  const marked = text
    .replace(/^&gt; ?/gm, "&gt; ")
    .replace(/^\s*(?:•|◦|▪) ?/gm, "- ")
    .replace(/(?<![\w*])\*(?![\s*])([^*\n]*[^*\s])\*(?![\w*])/g, "**$1**")
    .replace(/(?<![\w~])~(?![\s~])([^~\n]*[^~\s])~(?![\w~])/g, "~~$1~~")
    .replace(/<([^<>\n]+)>/g, (_all, inner: string) => {
      const [target = "", label] = inner.split("|");
      if (target.startsWith("@"))
        return `@${users.get(target.slice(1)) ?? label ?? "someone"}`;
      if (target.startsWith("#")) return `#${label || "channel"}`;
      if (target.startsWith("!date^")) return label ?? "";
      if (target.startsWith("!subteam")) return label ?? "@group";
      if (target.startsWith("!")) return `@${target.slice(1)}`;
      return label && label !== target && !target.endsWith(label)
        ? `[${label.replace(/[[\]]/g, "")}](${target})`
        : target.replace(/^mailto:/, "");
    });
  return unescape(marked);
}
