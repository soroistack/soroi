// Their content is not text for people, so it goes with the tag.
const HIDDEN = ["script", "style", "iframe", "object", "svg", "template"];

// Other tags lose only the tag. An unknown one like <name> is a placeholder in the text and stays.
const TAGS = new Set(
  "a abbr article aside b big blockquote body button caption center cite code col colgroup dd del details div dl dt em embed figcaption figure font footer form h1 h2 h3 h4 h5 h6 head header hr html i img input ins kbd label li link main mark meta nav ol p picture pre q s section small source span strike strong sub summary sup table tbody td tfoot th thead title tr u ul video audio wbr".split(
    " ",
  ),
);

const FENCE = /^[\s>]*(?:[-*+]\s+)?(`{3,}|~{3,})/;
const PIECE = /(`+)[^`]*\1|<!--|-->|<(\/?)([a-z][a-z0-9]*)\b[^<>]*>/gi;

/** Takes the HTML out of Markdown from another app. Code blocks and code spans stay as they are. */
export function cleanHtml(markdown: string): string {
  const lower = markdown.toLowerCase();
  // Without a closing tag "<script>" is a word in a sentence and hides nothing.
  const lastEnd = new Map<string, number>([
    ["!--", lower.lastIndexOf("-->")],
    ...HIDDEN.map(
      (tag) => [tag, lower.lastIndexOf(`</${tag}`)] as [string, number],
    ),
  ]);
  const out: string[] = [];
  let fence: string | null = null;
  let hidden: string | null = null;
  let lineStart = 0;
  for (const line of markdown.split("\n")) {
    const mark = hidden ? undefined : FENCE.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence)) fence = null;
      out.push(line);
    } else if (mark) {
      fence = mark;
      out.push(line);
    } else {
      let text = "";
      let last = 0;
      for (const match of line.matchAll(PIECE)) {
        const [piece, , slash, name] = match;
        if (!hidden) text += line.slice(last, match.index);
        last = match.index + piece.length;
        const tag = piece === "<!--" ? "!--" : name?.toLowerCase();
        if (hidden) {
          const ends =
            hidden === "!--" ? piece === "-->" : slash && tag === hidden;
          if (ends) hidden = null;
        } else if (!tag) text += piece;
        else if (!slash && (lastEnd.get(tag) ?? -1) > lineStart + match.index)
          hidden = tag;
        else if (tag === "br") text += "\n";
        else if (!TAGS.has(tag)) text += piece;
      }
      if (!hidden) text += line.slice(last);
      out.push(text);
    }
    lineStart += line.length + 1;
  }
  return out.join("\n");
}
