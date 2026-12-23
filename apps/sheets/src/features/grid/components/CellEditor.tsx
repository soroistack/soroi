import type { KeyboardEvent } from "react";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";

// Typed text in the active cell. It grows to the right with the text.
export function CellEditor({
  text,
  row,
  left,
  width,
  focus,
  onChange,
  onKeyDown,
}: {
  text: string;
  row: number;
  left: number;
  width: number;
  focus: boolean;
  onChange: (text: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      autoFocus={focus}
      value={text}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      onFocus={(event) =>
        event.target.setSelectionRange(
          event.target.value.length,
          event.target.value.length,
        )
      }
      spellCheck={false}
      aria-label="Cell text"
      className="border-accent bg-surface text-fg absolute z-10 h-7 border-2 px-1 text-sm shadow-lg outline-none"
      style={{
        top: HEAD_H + row * ROW_H - 1,
        left: HEAD_W + left - 1,
        minWidth: width + 1,
        width: `${Math.max(width + 1, text.length * 8 + 24)}px`,
      }}
    />
  );
}
