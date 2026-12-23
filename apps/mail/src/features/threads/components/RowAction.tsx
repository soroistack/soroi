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
      onClick={onClick}
      className="text-fg-muted hover:text-fg hover:bg-surface rounded-chip grid size-7 cursor-pointer place-items-center transition-colors"
    >
      <Icon className="size-4" />
    </button>
  );
}
