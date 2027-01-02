import { cn } from "@soroi/ui";
import { Monitor, Smartphone } from "lucide-react";

const WIDTHS = [
  { isPhone: false, label: "Desktop", icon: Monitor },
  { isPhone: true, label: "Phone", icon: Smartphone },
];

export function WidthToggle({
  isPhone,
  onChange,
}: {
  isPhone: boolean;
  onChange: (isPhone: boolean) => void;
}) {
  return (
    <div className="hidden gap-1 sm:flex">
      {WIDTHS.map(({ label, icon: Icon, ...width }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          aria-pressed={width.isPhone === isPhone}
          onClick={() => onChange(width.isPhone)}
          className={cn(
            "rounded-chip grid size-8 cursor-pointer place-items-center transition-colors",
            width.isPhone === isPhone
              ? "bg-raised text-fg"
              : "text-fg-subtle hover:text-fg",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}
