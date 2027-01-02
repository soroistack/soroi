import { cn } from "@soroi/ui";

export function TagPicker({
  known,
  tags,
  onChange,
}: {
  known: string[];
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const choices = [
    { label: "Everybody", isOn: !tags.length, next: [] as string[] },
    ...known.map((tag) => ({
      label: tag,
      isOn: tags.includes(tag),
      next: tags.includes(tag)
        ? tags.filter((item) => item !== tag)
        : [...tags, tag],
    })),
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {choices.map(({ label, isOn, next }) => (
        <button
          key={label}
          type="button"
          aria-pressed={isOn}
          onClick={() => onChange(next)}
          className={cn(
            "rounded-chip cursor-pointer px-3 py-1.5 text-sm transition-colors",
            isOn
              ? "bg-accent text-accent-ink"
              : "bg-raised text-fg-muted hover:text-fg",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
