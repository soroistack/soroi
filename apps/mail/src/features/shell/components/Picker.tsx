import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { cn, Modal } from "@soroi/ui";
import { fieldLook } from "~/features/shell/look";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

export interface PickerRow {
  id: string;
  name: string;
  detail?: string;
  icon?: ReactNode;
  keys?: string;
  run: () => void;
  /** Stays open after it ran. */
  stays?: boolean;
}

/** Type, move with the arrows, press Enter. The command list and the label list are both this. */
export function Picker({
  title,
  placeholder,
  startText = "",
  rowsFor,
  onClose,
}: {
  title: string;
  placeholder: string;
  startText?: string;
  rowsFor: (text: string) => PickerRow[];
  onClose: () => void;
}) {
  const [text, setText] = useState(startText);
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");
  const rows = rowsFor(text.trim());
  const at = Math.min(index, rows.length - 1);
  const close = () => {
    onClose();
    // The dialog is gone after this event.
    requestAnimationFrame(focusPage);
  };
  const choose = (row: PickerRow) => {
    if (!row.stays) close();
    row.run();
  };
  return (
    <Modal title={title} onClose={close}>
      <input
        autoFocus
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIndex(0);
        }}
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (step) {
            event.preventDefault();
            setIndex(Math.max(0, Math.min(at + step, rows.length - 1)));
          } else if (event.key === "Enter" && rows[at]) {
            event.preventDefault();
            choose(rows[at]);
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={300}
        className={cn(fieldLook, "h-11 text-base")}
      />
      <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
        {rows.map((row, i) => (
          <li
            key={row.id}
            ref={
              i === at
                ? (element) => element?.scrollIntoView({ block: "nearest" })
                : undefined
            }
          >
            <button
              type="button"
              tabIndex={-1}
              onMouseMove={(event) => {
                const spot = `${event.screenX},${event.screenY}`;
                if (spot === pointer.current) return;
                pointer.current = spot;
                setIndex(i);
              }}
              onClick={() => choose(row)}
              className={cn(
                "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm transition-colors",
                i === at && "bg-accent/12",
              )}
            >
              {row.icon}
              <span className="min-w-0 flex-1 truncate">
                {row.name}
                {row.detail ? (
                  <span className="text-fg-subtle ml-3">{row.detail}</span>
                ) : null}
              </span>
              {row.keys ? <KeyHint keys={row.keys} /> : null}
            </button>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">Nothing found.</li>
        ) : null}
      </ul>
    </Modal>
  );
}
