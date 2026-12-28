import type { LucideIcon } from "lucide-react";
import { cn } from "@soroi/ui";
import { shortcutLabel } from "~/features/editor/shortcut-label";

export function FormatButton({
  label,
  icon: Icon,
  keys,
  mac,
  active = false,
  spin = false,
  disabled,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  keys: string[] | null;
  /** Null until the editor mounts, so the server and the first render show no shortcut. */
  mac: boolean | null;
  active?: boolean;
  spin?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={
        keys && mac !== null ? `${label}  ${shortcutLabel(keys, mac)}` : label
      }
      disabled={disabled}
      // mousedown keeps the editor focused, so the selection stays.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded-chip text-fg-muted flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4",
        active
          ? "bg-accent/15 text-accent"
          : "hover:not-disabled:bg-raised hover:not-disabled:text-fg",
      )}
    >
      <Icon className={spin ? "animate-spin" : ""} />
    </button>
  );
}
