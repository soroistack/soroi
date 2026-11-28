import hljs from "highlight.js";

// Files above this size show as plain text. Highlighting them costs more than the page budget.
const maxHighlightBytes = 256 * 1024;

const byFileName: Record<string, string> = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  "go.mod": "go",
};

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function plainLines(source: string) {
  return source.replace(/\n$/, "").split("\n").map(escapeHtml);
}

function languageOf(fileName: string) {
  const named = byFileName[fileName];
  if (named) return named;
  const dot = fileName.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = fileName.slice(dot + 1).toLowerCase();
  return hljs.getLanguage(ext) ? ext : null;
}

// Splits highlighted HTML into lines. A span that crosses a line break is closed at the end of the line and
// opened again on the next, so every line is valid HTML on its own.
export function splitHighlighted(html: string) {
  const lines: string[] = [];
  const open: string[] = [];
  let current = "";
  const tag = /<span[^>]*>|<\/span>|\n/g;
  let at = 0;
  for (const match of html.matchAll(tag)) {
    current += html.slice(at, match.index);
    at = match.index + match[0].length;
    if (match[0] === "\n") {
      lines.push(current + "</span>".repeat(open.length));
      current = open.join("");
    } else if (match[0] === "</span>") {
      open.pop();
      current += match[0];
    } else {
      open.push(match[0]);
      current += match[0];
    }
  }
  lines.push(current + html.slice(at));
  return lines;
}

// One HTML string per source line. Token classes are highlight.js's, so the theme lives in CSS.
export function highlightLines(fileName: string, source: string) {
  const language = languageOf(fileName);
  if (!language || source.length > maxHighlightBytes) return plainLines(source);
  try {
    const { value } = hljs.highlight(source.replace(/\n$/, ""), {
      language,
      ignoreIllegals: true,
    });
    return splitHighlighted(value);
  } catch {
    return plainLines(source);
  }
}
