import MarkdownIt from "markdown-it";

// Raw HTML in a repo's markdown stays escaped, so a README cannot run scripts. markdown-it also refuses
// javascript: links.
const markdown = new MarkdownIt({ html: false, linkify: true });

export function renderMarkdown(source: string) {
  return markdown.render(source);
}

export function isMarkdown(path: string) {
  const lower = path.toLowerCase();
  return lower.endsWith(".md") || lower.endsWith(".markdown");
}

// Comments keep their line breaks, like a chat message.
const commentMarkdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});

export function renderComment(source: string) {
  return commentMarkdown.render(source);
}
