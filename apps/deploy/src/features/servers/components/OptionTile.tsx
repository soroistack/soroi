import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

interface OptionTileProps {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  // Why the option is disabled, read by screen readers and shown as a tooltip.
  disabledReason?: string;
  className?: string;
  children: ReactNode;
}

// One choice in a wizard step. Groups of tiles sit in a role="radiogroup".
export function OptionTile({
  selected,
  disabled = false,
  onSelect,
  disabledReason,
  className,
  children,
}: OptionTileProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      title={disabled ? disabledReason : undefined}
      onClick={() => {
        if (!disabled) onSelect();
      }}
      className={cn(
        "rounded-control border-line bg-raised/35 relative flex w-full cursor-pointer flex-col gap-1 border px-3.5 py-3 text-left transition-[background-color,border-color,box-shadow,scale] duration-150 ease-out active:not-aria-disabled:scale-[0.99]",
        "hover:not-aria-disabled:border-ion/45 hover:not-aria-disabled:bg-raised/60",
        selected &&
          "border-ion/70 bg-ion/8 shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--color-ion)_35%,transparent)]",
        disabled && "cursor-not-allowed opacity-45",
        className,
      )}
    >
      {children}
    </button>
  );
}
