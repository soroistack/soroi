import type {
  SuggestionKeyDownProps,
  SuggestionProps,
} from "@tiptap/suggestion";
import type { LinkCandidate } from "~/features/pages/link-candidates";
import { PluginKey } from "@tiptap/pm/state";
import {
  mergeAttributes,
  Node,
  ReactNodeViewRenderer,
  ReactRenderer,
} from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import { LinkMenu } from "~/features/pages/components/LinkMenu";
import { PageLinkView } from "~/features/pages/components/PageLinkView";

type Options = {
  candidates: (query: string) => LinkCandidate[];
  createPage: (title: string) => Promise<{ id: string }>;
};

type MenuProps = SuggestionProps<LinkCandidate, LinkCandidate>;

// Keeps the highlighted row here, so LinkMenu stays a plain component without a ref.
function menuRenderer() {
  let renderer: ReactRenderer | null = null;
  let unmount: (() => void) | null = null;
  let current: MenuProps | null = null;
  let index = 0;

  function update() {
    renderer?.updateProps({
      items: current?.items ?? [],
      index,
      onPick: (item: LinkCandidate) => current?.command(item),
    });
  }

  return {
    onStart(props: MenuProps) {
      current = props;
      index = 0;
      renderer = new ReactRenderer(LinkMenu, {
        editor: props.editor,
        props: { items: props.items, index, onPick: props.command },
      });
      unmount = props.mount(renderer.element);
    },
    onUpdate(props: MenuProps) {
      current = props;
      index = 0;
      update();
    },
    onKeyDown({ event }: SuggestionKeyDownProps) {
      const count = current?.items.length ?? 0;
      if (event.key === "ArrowDown" && count > 0) {
        index = (index + 1) % count;
        update();
        return true;
      }
      if (event.key === "ArrowUp" && count > 0) {
        index = (index - 1 + count) % count;
        update();
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const item = current?.items[index];
        if (item) current?.command(item);
        return Boolean(item);
      }
      return false;
    },
    onExit() {
      unmount?.();
      renderer?.destroy();
      renderer = null;
      unmount = null;
      current = null;
    },
  };
}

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
    const { candidates, createPage } = this.options;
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
        render: menuRenderer,
      }),
    ];
  },
});
