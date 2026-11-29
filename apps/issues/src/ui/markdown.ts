import MarkdownIt from "markdown-it";

// Raw HTML stays escaped, so issue text cannot inject markup. Links open in a new tab.
const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

const defaultLink =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) =>
    self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (token) {
    token.attrSet("target", "_blank");
    token.attrSet("rel", "noreferrer noopener");
  }
  return defaultLink(tokens, idx, options, env, self);
};

export function renderMarkdown(text: string) {
  return md.render(text);
}
