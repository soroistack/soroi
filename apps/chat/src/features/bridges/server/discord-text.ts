import type { Dialect } from "~/features/bridges/render-message";

const escapeDiscord = (text: string) =>
  text
    .replace(/[\\*_~`|]/g, "\\$&")
    .replace(/<(?=[@#:/a-z])/gi, "\\<")
    .replace(/^(\s*)([>#-])/gm, "$1\\$2");

// A fence inside a block would end it early. The character after the first mark does not show.
const safeCode = (text: string) => text.replaceAll("```", "`\u{200b}``");

export const discordMarkdown: Dialect = {
  limit: 2000,
  escape: escapeDiscord,
  marks: {
    bold: (inner) => `**${inner}**`,
    italic: (inner) => `_${inner}_`,
    strike: (inner) => `~~${inner}~~`,
  },
  code: (text) => `\`${text}\``,
  codeBlock: (text, language) =>
    `\`\`\`${language ?? ""}\n${safeCode(text)}\n\`\`\``,
  link: (href, label) =>
    label === escapeDiscord(href) ? href : `[${label}](${href})`,
  quote: (lines) => lines.map((line) => `> ${line}`).join("\n"),
  bullet: "-",
};

export type DiscordNames = {
  users: Map<string, string>;
  channels: Map<string, string>;
};

/** Discord's Markdown as a Chat message. Code stays as it is. */
export function fromDiscord(content: string, names: DiscordNames) {
  return content
    .split(/(`{3}[\s\S]*?`{3}|`[^`\n]+`)/)
    .map((part, index) => (index % 2 ? part : convert(part, names)))
    .join("");
}

function convert(text: string, { users, channels }: DiscordNames) {
  return text
    .replace(
      /<@!?(\d+)>/g,
      (_all, id: string) => `@${users.get(id) ?? "someone"}`,
    )
    .replace(/<@&\d+>/g, "@role")
    .replace(
      /<#(\d+)>/g,
      (_all, id: string) => `#${channels.get(id) ?? "channel"}`,
    )
    .replace(/<a?:(\w+):\d+>/g, ":$1:")
    .replace(
      /<t:(\d{1,12})(?::\w)?>/g,
      (_all, seconds: string) =>
        `${new Date(Number(seconds) * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`,
    )
    .replace(/<(https?:\/\/[^\s>]+)>/g, "$1")
    .replace(/^>>> ([\s\S]*)/m, (_all, rest: string) =>
      rest
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n"),
    )
    .replace(/^#{1,3} (.+)$/gm, "**$1**")
    .replace(/^-# /gm, "")
    .replace(/^\s*[*-] /gm, "- ")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(?<![*\\])\*\*\*([^*\n]+)\*\*\*(?!\*)/g, "**_$1_**")
    .replace(/(?<![*\\])\*(?![\s*])([^*\n]*[^*\s\\])\*(?!\*)/g, "_$1_")
    .replace(/\\([^\w\s])/g, "$1");
}
