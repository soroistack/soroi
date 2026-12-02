import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

// The nodes a description or comment can hold. Text is stored as Markdown, so every node here
// needs a Markdown form: a node without one would be lost on the next save.
export const contentExtensions = [
  StarterKit.configure({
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
];

export const editorExtensions = [...contentExtensions, Markdown];
