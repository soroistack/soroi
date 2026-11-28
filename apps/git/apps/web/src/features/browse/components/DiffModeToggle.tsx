import type { DiffMode } from "~/features/browse/diff-mode";
import { setDiffMode, useDiffMode } from "~/features/browse/diff-mode";

const options: [DiffMode, string][] = [
  ["inline", "Inline"],
  ["split", "Side by side"],
];

export function DiffModeToggle() {
  const mode = useDiffMode();
  return (
    <div
      className="rounded-control border-line bg-raised/40 text-caption flex gap-0.5 border p-0.5"
      role="group"
      aria-label="Diff layout"
    >
      {options.map(([m, label]) => (
        <button
          key={m}
          type="button"
          onClick={() => setDiffMode(m)}
          aria-pressed={mode === m}
          className={`rounded-chip h-7 cursor-pointer px-2.5 transition-colors ${mode === m ? "bg-surface text-fg font-medium shadow-sm" : "text-fg-muted hover:text-fg"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
