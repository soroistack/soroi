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

// The editor saves underlined text as <u>text</u>. It is the one HTML tag that renders.
md.inline.ruler.before("html_inline", "underline", (state, silent) => {
  const start = state.pos + 3;
  const end = state.src.indexOf("</u>", start);
  if (!state.src.startsWith("<u>", state.pos) || end < 0 || end > state.posMax)
    return false;
  if (!silent) {
    const { posMax } = state;
    state.push("u_open", "u", 1);
    state.pos = start;
    state.posMax = end;
    md.inline.tokenize(state);
    state.push("u_close", "u", -1);
    state.posMax = posMax;
  }
  state.pos = end + 4;
  return true;
});

// "- [ ] text" items show as checkboxes, like in the editor. The box is read-only here.
const taskPrefix = /^\[([ xX])\]\s/;
md.core.ruler.after("inline", "task_lists", (state) => {
  const tokens = state.tokens;
  tokens.forEach((inline, i) => {
    const item = tokens[i - 2];
    const first = inline.children?.[0];
    const match = taskPrefix.exec(inline.content);
    if (
      inline.type !== "inline" ||
      tokens[i - 1]?.type !== "paragraph_open" ||
      item?.type !== "list_item_open" ||
      first?.type !== "text" ||
      !match
    )
      return;
    const checked = match[1] !== " ";
    first.content = first.content.replace(taskPrefix, "");
    item.attrSet("data-type", "taskItem");
    item.attrSet("data-checked", String(checked));
    const box = new state.Token("html_inline", "", 0);
    box.content = `<input type="checkbox" disabled${checked ? " checked" : ""}>`;
    inline.children?.unshift(box);
    for (let j = i - 3; j >= 0; j--) {
      const list = tokens[j];
      if (list?.type === "bullet_list_open" && list.level === item.level - 1) {
        list.attrSet("data-type", "taskList");
        break;
      }
    }
  });
});

export function renderMarkdown(text: string) {
  return md.render(text);
}
