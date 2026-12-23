import type { Editor } from "@tiptap/react";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

function hrefOf(value: string) {
  const text = value.trim();
  if (!text || SCHEME.test(text) || text.startsWith("/")) return text;
  return EMAIL.test(text) ? `mailto:${text}` : `https://${text}`;
}

// Sets, changes or removes the web link on the selected text.
export function LinkForm({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const current = editor.getAttributes("link").href as string | undefined;
  const [value, setValue] = useState(current ?? "");

  function close() {
    onClose();
    editor.commands.focus();
  }

  function save() {
    const href = hrefOf(value);
    if (!href) return remove();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !current) {
      chain
        .insertContent({
          type: "text",
          text: value.trim(),
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      chain.setLink({ href }).run();
    }
    // Puts the caret after the link, so the next keystroke does not replace or extend it.
    editor
      .chain()
      .setTextSelection(editor.state.selection.to)
      .unsetMark("link")
      .run();
    onClose();
  }

  function remove() {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
      className="rounded-control bg-surface shadow-menu animate-pop-in absolute top-full left-0 z-20 mt-2 flex w-80 max-w-[calc(100vw-1.5rem)] items-center gap-1.5 p-1.5"
    >
      <input
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Paste or type a link"
        aria-label="Link address"
        className={`${inputClasses} h-8`}
      />
      {current && (
        <Button type="button" variant="ghost" size="sm" onClick={remove}>
          Remove
        </Button>
      )}
      <Button type="submit" variant="primary" size="sm">
        Save
      </Button>
    </form>
  );
}
