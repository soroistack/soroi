import { useState } from "react";
import { Button, Modal, inputClasses } from "@soroi/ui";

// Asks for a file name: to rename a PDF or to save a copy.
export function NameDialog({
  title,
  initial,
  action,
  onClose,
  onDone,
}: {
  title: string;
  initial: string;
  action: string;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onDone(name.trim());
        }}
      >
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => event.stopPropagation()}
          aria-label="File name"
          className={inputClasses}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            {action}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
