import type { BlockCommand } from "~/features/pages/components/block-commands";
import { PluginKey } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import { findBlockCommands } from "~/features/pages/components/block-commands";
import { SlashMenu } from "~/features/pages/components/SlashMenu";
import { suggestionMenu } from "~/features/pages/components/suggestion-menu";

// Typing "/" at the start of a line or after a space opens a menu of block types.
export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion<BlockCommand, BlockCommand>({
        editor: this.editor,
        pluginKey: new PluginKey("slashMenu"),
        char: "/",
        placement: "bottom-start",
        allow: ({ state, range }) =>
          !state.doc.resolve(range.from).parent.type.spec.code,
        items: ({ query }) => findBlockCommands(query),
        command: ({ editor, range, props }) => {
          props.apply(editor.chain().focus().deleteRange(range)).run();
        },
        render: suggestionMenu(SlashMenu),
      }),
    ];
  },
});
