import type { LinkCandidate } from "~/features/pages/link-candidates";
import { PluginKey } from "@tiptap/pm/state";
import { mergeAttributes, Node, ReactNodeViewRenderer } from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import { LinkMenu } from "~/features/pages/components/LinkMenu";
import { PageLinkView } from "~/features/pages/components/PageLinkView";
import { suggestionMenu } from "~/features/pages/components/suggestion-menu";

type Options = {
  candidates: (query: string) => LinkCandidate[];
  createPage: (title: string) => Promise<{ id: string }>;
  // Off for guests of a shared page: links to their own pages would not open for the owner.
  linking: boolean;
};

// An inline link to another page. It stores only the page id, so renames never break it.
export const PageLink = Node.create<Options>({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      candidates: () => [],
      createPage: () => Promise.reject(new Error("No createPage option.")),
      linking: true,
    };
  },

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page-link"),
        renderHTML: (attributes) => ({ "data-page-link": attributes.id }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "a[data-page-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "a",
      mergeAttributes(HTMLAttributes, { href: `/p/${node.attrs.id}` }),
      "Page link",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView, { as: "span" });
  },

  addProseMirrorPlugins() {
    const { candidates, createPage, linking } = this.options;
    if (!linking) return [];
    return [
      Suggestion<LinkCandidate, LinkCandidate>({
        editor: this.editor,
        pluginKey: new PluginKey("pageLinkMenu"),
        char: "[[",
        allowSpaces: true,
        placement: "bottom-start",
        items: ({ query }) => candidates(query),
        command: ({ editor, range, props }) => {
          if (props.kind === "page") {
            editor
              .chain()
              .focus()
              .insertContentAt(range, [
                { type: "pageLink", attrs: { id: props.id } },
                { type: "text", text: " " },
              ])
              .run();
            return;
          }
          editor.chain().focus().deleteRange(range).run();
          const at = editor.state.selection.from;
          void createPage(props.title).then((created) =>
            editor
              .chain()
              .insertContentAt(at, [
                { type: "pageLink", attrs: { id: created.id } },
                { type: "text", text: " " },
              ])
              .run(),
          );
        },
        render: suggestionMenu(LinkMenu),
      }),
    ];
  },
});
