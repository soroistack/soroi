import type { LucideIcon } from "lucide-react";

export function RowAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      tabIndex={-1}
      onClick={onClick}
      className="text-fg-muted hover:text-fg hover:bg-raised rounded-chip grid size-7 cursor-pointer place-items-center transition-colors"
    >
      <Icon className="size-4" />
    </button>
  );
}
