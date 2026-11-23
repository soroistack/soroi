import { setDiffMode, useDiffMode, type DiffMode } from "./diffMode";

const options: [DiffMode, string][] = [
  ["inline", "Inline"],
  ["split", "Side by side"],
];

export function DiffModeToggle() {
  const mode = useDiffMode();
  return (
    <div className="flex gap-0.5 rounded-control border border-line bg-raised/40 p-0.5 text-caption" role="group" aria-label="Diff layout">
      {options.map(([m, label]) => (
        <button
          key={m}
          type="button"
          onClick={() => setDiffMode(m)}
          aria-pressed={mode === m}
          className={`h-7 cursor-pointer rounded-chip px-2.5 transition-colors ${mode === m ? "bg-surface font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
