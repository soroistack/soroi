import { Image } from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

// Images are inline, so they work in lists and between words like in any Markdown. Tiptap takes a line
// with only an image out of its paragraph, where an inline node cannot be. This keeps the paragraph.
const ImageParagraph = Paragraph.extend({
  parseMarkdown(token, helpers) {
    const tokens = token.tokens ?? [];
    if (tokens.length === 1 && tokens[0]?.type === "image")
      return helpers.createNode(
        "paragraph",
        undefined,
        helpers.parseInline(tokens),
      );
    return this.parent?.(token, helpers) ?? [];
  },
});

// The nodes a description or comment can hold. Text is stored as Markdown, so every node here
// needs a Markdown form: a node without one would be lost on the next save.
export const contentExtensions = [
  ImageParagraph,
  StarterKit.configure({
    paragraph: false,
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      HTMLAttributes: { target: "_blank", rel: "noreferrer noopener" },
    },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  Image.configure({ inline: true }),
];

export const editorExtensions = [...contentExtensions, Markdown];
