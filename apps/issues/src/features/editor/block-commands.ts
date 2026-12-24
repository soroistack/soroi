import type { ChainedCommands, Editor } from "@tiptap/react";
import type { LucideIcon } from "lucide-react";
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  SquareCode,
} from "lucide-react";

export interface BlockCommand {
  id: string;
  label: string;
  icon: LucideIcon;
  /** The editor's own shortcut, shown as a hint. Null when there is none. */
  keys: string[] | null;
  words: string;
  isActive: (editor: Editor) => boolean;
  apply: (chain: ChainedCommands) => ChainedCommands;
}

// The same blocks as in Soroi Notes, and the checklist that descriptions already have.
export const BLOCK_COMMANDS: BlockCommand[] = [
  {
    id: "paragraph",
    label: "Text",
    icon: Pilcrow,
    keys: ["Mod", "Alt", "0"],
    words: "paragraph plain normal",
    isActive: (editor) => editor.isActive("paragraph"),
    apply: (chain) => chain.setParagraph(),
  },
  ...(
    [
      [1, Heading1],
      [2, Heading2],
      [3, Heading3],
    ] as const
  ).map(([level, icon]) => ({
    id: `heading${level}`,
    label: `Heading ${level}`,
    icon,
    keys: ["Mod", "Alt", String(level)],
    words: `h${level} title`,
    isActive: (editor: Editor) => editor.isActive("heading", { level }),
    apply: (chain: ChainedCommands) => chain.toggleHeading({ level }),
  })),
  {
    id: "bulletList",
    label: "Bullet list",
    icon: List,
    keys: ["Mod", "Shift", "8"],
    words: "unordered ul points",
    isActive: (editor) => editor.isActive("bulletList"),
    apply: (chain) => chain.toggleBulletList(),
  },
  {
    id: "orderedList",
    label: "Numbered list",
    icon: ListOrdered,
    keys: ["Mod", "Shift", "7"],
    words: "ordered ol",
    isActive: (editor) => editor.isActive("orderedList"),
    apply: (chain) => chain.toggleOrderedList(),
  },
  {
    id: "taskList",
    label: "Checklist",
    icon: ListChecks,
    keys: ["Mod", "Shift", "9"],
    words: "todo task checkbox",
    isActive: (editor) => editor.isActive("taskList"),
    apply: (chain) => chain.toggleTaskList(),
  },
  {
    id: "blockquote",
    label: "Quote",
    icon: Quote,
    keys: ["Mod", "Shift", "B"],
    words: "blockquote citation",
    isActive: (editor) => editor.isActive("blockquote"),
    apply: (chain) => chain.toggleBlockquote(),
  },
  {
    id: "codeBlock",
    label: "Code block",
    icon: SquareCode,
    keys: ["Mod", "Alt", "C"],
    words: "pre snippet",
    isActive: (editor) => editor.isActive("codeBlock"),
    apply: (chain) => chain.toggleCodeBlock(),
  },
  {
    id: "horizontalRule",
    label: "Divider",
    icon: Minus,
    keys: null,
    words: "hr line rule separator",
    isActive: () => false,
    apply: (chain) => chain.setHorizontalRule(),
  },
];

/** Commands whose label or words start with the query, for the "/" menu. */
export function findBlockCommands(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return BLOCK_COMMANDS;
  return BLOCK_COMMANDS.filter(
    (command) =>
      `${command.label} ${command.words}`
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.startsWith(needle)) ||
      command.label.toLowerCase().startsWith(needle),
  );
}
