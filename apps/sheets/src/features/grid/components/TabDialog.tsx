import { useState } from "react";
import { Button, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { ArrowLeft, ArrowRight, Trash2 } from "lucide-react";

export function TabDialog({
  name,
  index,
  count,
  onRename,
  onMove,
  onDelete,
  onClose,
}: {
  name: string;
  index: number;
  count: number;
  onRename: (name: string) => void;
  onMove: (position: number) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(name);
  return (
    <Modal title="Tab" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim() && text.trim() !== name) onRename(text.trim());
          onClose();
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Name
          <input
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={80}
            className={`${inputClasses} h-10`}
          />
        </label>
        <p className="text-fg-subtle text-caption">
          Formulas that name this tab follow the new name.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowLeft />
            Move left
          </Button>
          <Button
            size="sm"
            disabled={index >= count - 1}
            onClick={() => onMove(index + 1)}
          >
            <ArrowRight />
            Move right
          </Button>
          {count > 1 ? (
            <ConfirmButton
              size="sm"
              variant="ghost"
              confirmLabel="Delete the tab?"
              onConfirm={onDelete}
              className="ml-auto"
            >
              <Trash2 />
              Delete
            </ConfirmButton>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
