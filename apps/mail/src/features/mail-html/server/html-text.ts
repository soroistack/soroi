import { Parser } from "htmlparser2";

const HIDDEN = new Set(["script", "style", "head", "title", "template"]);
const BLOCKS = new Set(
  "address article blockquote br div dl dt dd footer h1 h2 h3 h4 h5 h6 header hr li ol p pre section table tr ul".split(
    " ",
  ),
);
// Spaces, and the characters without a width that newsletters fill their preview text with.
const SPACE = /[\s\p{Cf}\u{34f}]+/gu;

/** The readable text of an HTML mail, for the search, the preview and quotes. */
export function htmlText(html: string) {
  const parts: string[] = [];
  let hidden = 0;
  const parser = new Parser({
    onopentagname(name) {
      if (HIDDEN.has(name)) hidden += 1;
      if (BLOCKS.has(name)) parts.push("\n");
      if (name === "td" || name === "th") parts.push(" ");
    },
    ontext(text) {
      if (hidden === 0) parts.push(text.replace(/\s+/g, " "));
    },
    onclosetag(name) {
      if (HIDDEN.has(name)) hidden = Math.max(0, hidden - 1);
      if (BLOCKS.has(name)) parts.push("\n");
    },
  });
  parser.end(html);
  return parts
    .join("")
    .split("\n")
    .map((line) => line.replace(SPACE, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
