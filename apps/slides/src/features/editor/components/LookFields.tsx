import type { Accent, DeckLook } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import { ACCENTS } from "~/features/decks/deck";

/** Light or dark, and one accent colour, for the whole deck. */
export function LookFields({
  look,
  onChange,
}: {
  look: DeckLook;
  onChange: (look: DeckLook) => void;
}) {
  return (
    <div className="mt-auto flex flex-col gap-3 p-4">
      <span className="text-fg-muted text-caption font-medium">Deck look</span>
      <div
        className="bg-canvas/60 rounded-control grid grid-cols-2 p-0.5"
        role="radiogroup"
        aria-label="Theme"
      >
        {(["light", "dark"] as const).map((theme) => (
          <button
            key={theme}
            type="button"
            role="radio"
            aria-checked={look.theme === theme}
            onClick={() => onChange({ ...look, theme })}
            className={cn(
              "rounded-chip py-1 text-sm capitalize transition-colors",
              look.theme === theme
                ? "bg-raised text-fg"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {theme}
          </button>
        ))}
      </div>
      <div className="flex gap-2" role="radiogroup" aria-label="Accent">
        {(Object.keys(ACCENTS) as Accent[]).map((accent) => (
          <button
            key={accent}
            type="button"
            role="radio"
            aria-checked={look.accent === accent}
            aria-label={accent}
            title={accent}
            onClick={() => onChange({ ...look, accent })}
            className={cn(
              "size-7 rounded-full transition-transform hover:scale-110",
              look.accent === accent &&
                "ring-fg ring-offset-surface ring-2 ring-offset-2",
            )}
            style={{ background: ACCENTS[accent] }}
          />
        ))}
      </div>
    </div>
  );
}
