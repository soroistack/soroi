import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  Italic,
  Link,
  List,
  ListOrdered,
  SquareCode,
  Strikethrough,
  TextQuote,
} from "lucide-react";
import {
  toggleCodeBlock,
  toggleList,
  toggleQuote,
} from "~/features/messages/components/format-commands";
import { FormatButton } from "~/features/messages/components/FormatButton";

const FORMATS = [
  { id: "bold", label: "Bold", icon: Bold, keys: "B" },
  { id: "italic", label: "Italic", icon: Italic, keys: "I" },
  {
    id: "strike",
    label: "Strikethrough",
    icon: Strikethrough,
    keys: "Shift+X",
  },
  { id: "link", label: "Link", icon: Link, keys: "K" },
  { id: "code", label: "Code", icon: Code, keys: "E" },
  { id: "codeBlock", label: "Code block", icon: SquareCode, keys: "Alt+C" },
  { id: "blockquote", label: "Quote", icon: TextQuote, keys: "Shift+B" },
  { id: "bulletList", label: "Bulleted list", icon: List, keys: "Shift+8" },
  {
    id: "orderedList",
    label: "Numbered list",
    icon: ListOrdered,
    keys: "Shift+7",
  },
] as const;

export function FormatBar({
  editor,
  onLink,
}: {
  editor: Editor | null;
  onLink: () => void;
}) {
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      FORMATS.filter((format) => current?.isActive(format.id)).map(
        (format) => format.id,
      ),
  });
  // The server does not know the keyboard, so shortcuts show once the editor is there.
  const mod = editor
    ? /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘ "
      : "Ctrl+"
    : null;

  function apply(id: (typeof FORMATS)[number]["id"]) {
    if (!editor) return;
    if (id === "link") onLink();
    else if (id === "codeBlock") toggleCodeBlock(editor);
    else if (id === "blockquote") toggleQuote(editor);
    else if (id === "bulletList" || id === "orderedList")
      toggleList(editor, id);
    else editor.chain().focus().toggleMark(id).run();
  }

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex min-w-0 flex-1 [scrollbar-width:none] items-center overflow-x-auto"
    >
      {FORMATS.map((format) => (
        <FormatButton
          key={format.id}
          label={format.label}
          title={mod ? `${format.label} (${mod}${format.keys})` : format.label}
          icon={format.icon}
          active={active?.includes(format.id) ?? false}
          disabled={!editor}
          onClick={() => apply(format.id)}
        />
      ))}
    </div>
  );
}
