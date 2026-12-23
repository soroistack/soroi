import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";

// New folder and rename. The dialog closes when the save works and stays open on an error.
export function NameDialog({
  title,
  label,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  label: string;
  initial: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  // Selects the name without the extension, like a file manager.
  const selectBase = (input: HTMLInputElement | null) => {
    if (!input || input.dataset.selected) return;
    input.dataset.selected = "1";
    const dot = initial.lastIndexOf(".");
    input.focus();
    input.setSelectionRange(0, dot > 0 ? dot : initial.length);
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || busy) return;
          setBusy(true);
          onSubmit(name.trim()).then(onClose, () => setBusy(false));
        }}
      >
        <TextField
          label={label}
          value={name}
          ref={selectBase}
          maxLength={255}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!name.trim() || busy}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
