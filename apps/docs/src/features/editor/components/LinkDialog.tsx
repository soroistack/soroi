import type { Editor } from "@tiptap/react";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";

// Adds http(s):// to a bare domain, so "soroi.dev" works.
function withScheme(href: string) {
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  if (trimmed.includes("@") && !trimmed.includes("/"))
    return `mailto:${trimmed}`;
  return `https://${trimmed}`;
}

export function LinkDialog({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const current = String(editor.getAttributes("link").href ?? "");
  const [href, setHref] = useState(current);

  function apply() {
    const chain = editor.chain().focus().extendMarkRange("link");
    if (href.trim()) chain.setLink({ href: withScheme(href) }).run();
    else chain.unsetLink().run();
    onClose();
  }

  return (
    <Modal title={current ? "Edit link" : "Add link"} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <TextField
          label="Address"
          autoFocus
          value={href}
          placeholder="https://"
          onChange={(event) => setHref(event.target.value)}
        />
        <div className="flex justify-end gap-2">
          {current ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .unsetLink()
                  .run();
                onClose();
              }}
            >
              Remove link
            </Button>
          ) : null}
          <Button type="submit" variant="primary" size="sm">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
