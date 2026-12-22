import type { ChainedCommands, Editor } from "@tiptap/react";
import { useState } from "react";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  Italic,
  Link,
  Strikethrough,
  Underline,
} from "lucide-react";
import { BLOCK_COMMANDS } from "~/features/pages/components/block-commands";
import { FormatButton } from "~/features/pages/components/FormatButton";
import { LinkForm } from "~/features/pages/components/LinkForm";
import { isMac } from "~/features/pages/components/shortcut-label";

const MARKS = [
  { id: "bold", label: "Bold", icon: Bold, keys: ["Mod", "B"] },
  { id: "italic", label: "Italic", icon: Italic, keys: ["Mod", "I"] },
  { id: "underline", label: "Underline", icon: Underline, keys: ["Mod", "U"] },
  {
    id: "strike",
    label: "Strikethrough",
    icon: Strikethrough,
    keys: ["Mod", "Shift", "S"],
  },
  { id: "code", label: "Inline code", icon: Code, keys: ["Mod", "E"] },
] as const;

const HEADINGS = BLOCK_COMMANDS.filter((command) =>
  command.id.startsWith("heading"),
);
const BLOCKS = BLOCK_COMMANDS.filter(
  (command) => command.id !== "paragraph" && !command.id.startsWith("heading"),
);

function run(
  editor: Editor | null,
  apply: (chain: ChainedCommands) => ChainedCommands,
) {
  if (editor) apply(editor.chain().focus()).run();
}

// Buttons for the formats the shortcuts and the "/" menu also give.
export function FormatBar({ editor }: { editor: Editor | null }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? [
            ...MARKS.filter((mark) => current.isActive(mark.id)).map(
              (mark) => mark.id as string,
            ),
            ...BLOCK_COMMANDS.filter((command) =>
              command.isActive(current),
            ).map((command) => command.id),
            ...(current.isActive("link") ? ["link"] : []),
          ]
        : [],
  });
  const on = new Set(active);
  const mac = editor ? isMac() : null;
  const disabled = !editor;

  return (
    <div className="sticky top-2 z-10 max-w-full self-start">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="rounded-control bg-surface shadow-menu flex items-center gap-0.5 overflow-x-auto p-1"
      >
        {HEADINGS.map((command) => (
          <FormatButton
            key={command.id}
            label={command.label}
            icon={command.icon}
            keys={command.keys}
            mac={mac}
            active={on.has(command.id)}
            disabled={disabled}
            onClick={() => run(editor, command.apply)}
          />
        ))}
        <span className="bg-line mx-1 h-5 w-px shrink-0" />
        {MARKS.map((mark) => (
          <FormatButton
            key={mark.id}
            label={mark.label}
            icon={mark.icon}
            keys={[...mark.keys]}
            mac={mac}
            active={on.has(mark.id)}
            disabled={disabled}
            onClick={() => run(editor, (chain) => chain.toggleMark(mark.id))}
          />
        ))}
        <FormatButton
          label="Link"
          icon={Link}
          keys={null}
          mac={mac}
          active={on.has("link") || linkOpen}
          disabled={disabled}
          onClick={() => setLinkOpen((open) => !open)}
        />
        <span className="bg-line mx-1 h-5 w-px shrink-0" />
        {BLOCKS.map((command) => (
          <FormatButton
            key={command.id}
            label={command.label}
            icon={command.icon}
            keys={command.keys}
            mac={mac}
            active={on.has(command.id)}
            disabled={disabled}
            onClick={() => run(editor, command.apply)}
          />
        ))}
      </div>
      {linkOpen && editor && (
        <LinkForm editor={editor} onClose={() => setLinkOpen(false)} />
      )}
    </div>
  );
}
