import type { ReactNode } from "react";
import { cn } from "@soroi/ui";
import { Ban } from "lucide-react";
import { Popover } from "~/ui/Popover";

// Hex values, so the .docx export writes the same colours.
export const TEXT_COLORS = [
  "#000000",
  "#434343",
  "#666666",
  "#999999",
  "#c00000",
  "#e36c09",
  "#b8860b",
  "#2e7d32",
  "#00838f",
  "#1f4e9c",
  "#5b2c9e",
  "#ad1457",
];

export const HIGHLIGHT_COLORS = [
  "#fff59d",
  "#ffe0b2",
  "#ffcdd2",
  "#f8bbd0",
  "#e1bee7",
  "#c5cae9",
  "#bbdefb",
  "#b2ebf2",
  "#c8e6c9",
  "#e6ee9c",
  "#eeeeee",
  "#d7ccc8",
];

export function ColorMenu({
  label,
  icon,
  colors,
  current,
  clearLabel,
  onPick,
  onClear,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  colors: string[];
  current: string | null;
  clearLabel: string;
  onPick: (color: string) => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  return (
    <Popover
      label={label}
      disabled={disabled}
      trigger={
        <span className="flex flex-col items-center">
          {icon}
          <span
            aria-hidden
            className="border-line-strong -mt-0.5 h-1 w-4 rounded-full border"
            style={{ background: current ?? "transparent" }}
          />
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-6 gap-1.5">
            {colors.map((color) => (
              <button
                key={color}
                type="button"
                role="menuitemradio"
                aria-checked={current === color}
                aria-label={color}
                title={color}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onPick(color);
                  close();
                }}
                className={cn(
                  "size-6 cursor-pointer rounded-full border border-black/15 transition-transform hover:scale-110",
                  current === color && "ring-accent ring-2 ring-offset-1",
                )}
                style={{ background: color }}
              />
            ))}
          </div>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onClear();
              close();
            }}
            className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg flex h-8 cursor-pointer items-center gap-2 px-2 text-sm [&_svg]:size-4"
          >
            <Ban />
            {clearLabel}
          </button>
        </div>
      )}
    </Popover>
  );
}
