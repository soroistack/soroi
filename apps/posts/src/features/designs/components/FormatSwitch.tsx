import { cn } from "@soroi/ui";

// The preview shapes. "main" shows each design in the size it was designed in.
const PREVIEWS = [
  { id: "main", label: "Main" },
  { id: "instagram-square", label: "Square" },
  { id: "instagram-story", label: "Story" },
  { id: "google-landscape", label: "Wide" },
  { id: "google-leaderboard", label: "Banner" },
];

export function FormatSwitch({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Preview size"
      className="rounded-control border-line bg-raised/50 flex border p-0.5"
    >
      {PREVIEWS.map((preview) => (
        <button
          key={preview.id}
          type="button"
          role="radio"
          aria-checked={value === preview.id}
          onClick={() => onChange(preview.id)}
          className={cn(
            "text-caption rounded-chip h-7 cursor-pointer px-3 transition-colors",
            value === preview.id
              ? "bg-surface text-fg shadow-sm"
              : "text-fg-muted hover:text-fg",
          )}
        >
          {preview.label}
        </button>
      ))}
    </div>
  );
}
