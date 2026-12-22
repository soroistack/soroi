import type { Editor } from "@tiptap/react";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { toast } from "sonner";
import { linkHref } from "~/features/messages/message-doc";

// Sets, changes or removes the link on the selected text. With nothing selected it asks for the text too.
export function LinkForm({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const [current] = useState(
    () => editor.getAttributes("link").href as string | undefined,
  );
  const [asksText] = useState(() => editor.state.selection.empty && !current);
  const [text, setText] = useState("");
  const [address, setAddress] = useState(current ?? "");

  function save() {
    const href = linkHref(address);
    if (!href) {
      toast.error("Use a web address or an e-mail address.");
      return;
    }
    const chain = editor.chain().focus();
    if (asksText)
      chain.insertContent({
        type: "text",
        text: text.trim() || address.trim(),
        marks: [{ type: "link", attrs: { href } }],
      });
    else chain.extendMarkRange("link").setLink({ href });
    // The caret goes after the link, so the next words are not part of it.
    chain
      .command(({ tr, commands }) => commands.setTextSelection(tr.selection.to))
      .unsetMark("link")
      .run();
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
          onClose();
          editor.commands.focus();
        }
        // A second Ctrl+K goes on to the "Jump to" palette.
        if ((event.metaKey || event.ctrlKey) && event.key === "k") onClose();
      }}
      className="rounded-panel bg-surface shadow-menu absolute bottom-full left-0 z-20 mb-2 flex w-96 max-w-full flex-col gap-2 p-2"
    >
      {asksText ? (
        <input
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Text"
          aria-label="Link text"
          className={`${inputClasses} h-9`}
        />
      ) : null}
      <div className="flex items-center gap-2">
        <input
          autoFocus={!asksText}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Paste or type a link"
          aria-label="Link address"
          className={`${inputClasses} h-9`}
        />
        {current ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          >
            Remove
          </Button>
        ) : null}
        <Button type="submit" variant="primary" size="sm">
          Save
        </Button>
      </div>
    </form>
  );
}
