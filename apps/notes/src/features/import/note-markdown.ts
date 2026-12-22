import { cleanHtml } from "@soroi/suite/clean-html";

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const FENCE = /^[\s>]*(?:[-*+]\s+)?(`{3,}|~{3,})/;

// Obsidian's "![[photo.png|300]]" as a Markdown image. An embedded note becomes a link to it.
function embeds(line: string) {
  return line.replace(
    /!\[\[([^[\]|\n]+)(?:\|[^[\]\n]*)?\]\]/g,
    (_whole, target: string) =>
      IMAGE.test(target)
        ? `![${target.split("/").at(-1)}](<${target}>)`
        : `[[${target}]]`,
  );
}

// Notes has no checkbox lists, so the box stays as a sign.
const boxes = (line: string) =>
  line.replace(
    /^([\s>]*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]\s/,
    (_whole, bullet: string, mark: string) =>
      `${bullet}${mark === " " ? "☐" : "☑"} `,
  );

/**
 * Splits a note into its title and Markdown that Notes can read. Notion cuts long file names and
 * writes the whole title as the first heading.
 */
export function readNote(name: string, text: string, fromNotion: boolean) {
  const properties = FRONTMATTER.exec(text);
  const body = cleanHtml(
    (properties ? text.slice(properties[0].length) : text).replace(
      /\r\n?/g,
      "\n",
    ),
  );
  const heading = /^\s*#[ \t]+(\S.*)(?:\n|$)/.exec(body);
  const title = heading?.[1]
    ?.trimEnd()
    .replace(/(?<!#)#+$/, "")
    .trimEnd();
  const isTitle = heading && title && (fromNotion || title === name);
  const lines: string[] = [];
  let fence: string | null = null;
  for (const line of (isTitle ? body.slice(heading[0].length) : body).split(
    "\n",
  )) {
    const mark = FENCE.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (fence && mark?.startsWith(fence)) fence = null;
    lines.push(fence || mark ? line : boxes(embeds(line)));
  }
  // The properties of an Obsidian note stay readable at its end.
  if (properties?.[1]?.trim())
    lines.push("", "```yaml", properties[1].trim(), "```");
  return {
    title: isTitle ? title : name,
    markdown: lines.join("\n"),
  };
}
