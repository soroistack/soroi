import { Marked } from "marked";

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const SAFE_LINK = /^(https?:|mailto:|#|\/)/i;

// Postmortems and updates come from people and agents and show on public pages.
// Raw HTML prints as text, and links and images keep only safe addresses.
const marked = new Marked({
  gfm: true,
  breaks: true,
  async: false,
  renderer: {
    html({ text }) {
      return escape(text);
    },
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!SAFE_LINK.test(href)) return label;
      return `<a href="${escape(href)}" rel="nofollow noopener" target="_blank">${label}</a>`;
    },
    image({ text }) {
      return escape(text);
    },
  },
});

export function renderMarkdown(markdown: string) {
  return marked.parse(markdown, { async: false });
}
