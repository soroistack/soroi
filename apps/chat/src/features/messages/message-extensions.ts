import { Extension, markInputRule } from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { Code } from "@tiptap/extension-code";
import { ListItem } from "@tiptap/extension-list";
import { Selection } from "@tiptap/pm/state";
import { StarterKit } from "@tiptap/starter-kit";
import {
  toggleCodeBlock,
  toggleList,
  toggleQuote,
} from "~/features/messages/components/format-commands";
import { isLinkHref } from "~/features/messages/message-text";

// Typing **bold**, _italic_, *italic* or ~~strike~~ formats it. Tiptap's own rules also format "5 * 3 *".
const MessageMarks = Extension.create({
  name: "messageMarks",
  // Before Tiptap's own shortcuts, which do not know that every line is a paragraph.
  priority: 1100,
  addInputRules() {
    const { bold, italic, strike } = this.editor.schema.marks;
    return [
      markInputRule({
        find: /(?<![\p{L}\p{N}*])\*\*(?=\S)([^*]*[^\s*])\*\*$/u,
        type: bold!,
      }),
      markInputRule({
        find: /(?<![\p{L}\p{N}*])\*(?=\S)([^*]*[^\s*])\*$/u,
        type: italic!,
      }),
      markInputRule({
        find: /(?<![\p{L}\p{N}_])_(?=\S)([^_]*[^\s_])_$/u,
        type: italic!,
      }),
      markInputRule({
        find: /(?<![\p{L}\p{N}~])~~(?=\S)([^~]*[^\s~])~~$/u,
        type: strike!,
      }),
    ];
  },
  addKeyboardShortcuts() {
    const { editor } = this;
    return {
      // A plain text selection: list and quote commands do nothing on Tiptap's select-all.
      "Mod-a": () => {
        const { doc } = editor.state;
        return editor.commands.setTextSelection({
          from: Selection.atStart(doc).from,
          to: Selection.atEnd(doc).to,
        });
      },
      "Mod-Shift-x": () => editor.commands.toggleStrike(),
      "Mod-Alt-c": () => toggleCodeBlock(editor),
      "Mod-Shift-b": () => toggleQuote(editor),
      "Mod-Shift-7": () => toggleList(editor, "orderedList"),
      "Mod-Shift-8": () => toggleList(editor, "bulletList"),
    };
  },
});

/** Tiptap's own typing rules that stay on, next to the ones above. */
export const INPUT_RULES = [
  "messageMarks",
  "link",
  "code",
  "codeBlock",
  "blockquote",
  "bulletList",
  "orderedList",
];

// Only what a message can store as text: one level of lists and quotes, no headings.
export const messageExtensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    heading: false,
    horizontalRule: false,
    listItem: false,
    underline: false,
    trailingNode: false,
    link: {
      autolink: false,
      openOnClick: false,
      markdownLinks: true,
      isAllowedUri: (href) => isLinkHref(href),
    },
  }),
  Blockquote.extend({ content: "paragraph+" }),
  Code.extend({ excludes: "" }),
  ListItem.extend({ content: "paragraph" }),
  MessageMarks,
];
