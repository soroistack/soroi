import type { CopyInput } from "~/features/copies/copy";
import type { BlockAdjust, BlockId } from "~/features/designs/adjust";
import type { Format } from "~/features/export/formats";
import { Button, cn, inputClasses } from "@soroi/ui";
import { RotateCcw } from "lucide-react";
import { COPY_LIMITS } from "~/features/copies/copy";
import { BLOCK_LABELS, LIMITS } from "~/features/designs/adjust";
import { isTextBlock } from "~/features/designs/editor-blocks";

const TEXT_ROWS = { kicker: 1, headline: 2, body: 3, cta: 2 } as const;

// Edits one selected block: where the edit applies, its size, hidden or not, and its text.
export function BlockPanel({
  block,
  value,
  scope,
  format,
  ownEdit,
  copy,
  onScope,
  onChange,
  onReset,
  onCopy,
}: {
  block: BlockId;
  value: BlockAdjust;
  scope: string;
  format: Format;
  // True when this size has its own edit of the block.
  ownEdit: boolean;
  copy: CopyInput | null;
  onScope: (scope: string) => void;
  onChange: (value: BlockAdjust) => void;
  onReset: () => void;
  onCopy: (next: CopyInput) => void;
}) {
  const scopes = [
    { id: "all", label: "All sizes" },
    { id: format.id, label: `Only ${format.name}` },
  ];
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold">{BLOCK_LABELS[block]}</h2>
      <div className="flex flex-col gap-1.5">
        <span className="text-fg-subtle text-caption">
          Moves and sizes apply to
        </span>
        <div
          role="radiogroup"
          aria-label="Where the edit applies"
          className="rounded-control border-line bg-raised/50 flex border p-0.5"
        >
          {scopes.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={scope === option.id}
              onClick={() => onScope(option.id)}
              className={cn(
                "text-caption rounded-chip h-7 flex-1 cursor-pointer truncate px-2 transition-colors",
                scope === option.id
                  ? "bg-surface text-fg shadow-sm"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {scope !== "all" && !ownEdit ? (
          <span className="text-fg-subtle text-2xs">
            This size follows all sizes until you change it here.
          </span>
        ) : null}
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-sm font-medium">
          Size
          <span className="text-fg-subtle tabular-nums">
            {Math.round(value.scale * 100)}%
          </span>
        </span>
        <input
          type="range"
          min={LIMITS.minScale}
          max={LIMITS.maxScale}
          step={0.05}
          value={value.scale}
          onChange={(event) =>
            onChange({ ...value, scale: Number(event.target.value) })
          }
          className="accent-accent"
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onChange({ ...value, hidden: !value.hidden })}
        >
          {value.hidden ? "Show" : "Hide"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onReset}>
          <RotateCcw />
          {scope === "all" ? "Reset" : "Follow all sizes"}
        </Button>
      </div>
      <p className="text-fg-subtle text-caption">
        Drag the block on the canvas, or select it and use the arrow keys. Shift
        moves further.
      </p>
      {isTextBlock(block) && copy ? (
        <label className="flex flex-col gap-1.5">
          <span className="flex justify-between text-sm font-medium">
            Text
            <span className="text-fg-subtle text-caption tabular-nums">
              {copy[block].length}/{COPY_LIMITS[block]}
            </span>
          </span>
          <textarea
            rows={TEXT_ROWS[block]}
            maxLength={COPY_LIMITS[block]}
            value={copy[block]}
            onChange={(event) =>
              onCopy({ ...copy, [block]: event.target.value })
            }
            className={cn(inputClasses, "resize-y py-1.5")}
          />
          <span className="text-fg-subtle text-2xs">
            Text belongs to the copy, so it changes on every design that shows
            it.
            {block === "headline" ? " Enter starts a second line." : ""}
          </span>
        </label>
      ) : null}
      {block === "card" && copy ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Card points</span>
          {[0, 1, 2].map((i) => {
            const point = copy.points[i] ?? { title: "", text: "" };
            // Empty rows drop out. A row with text but no title waits until it has one.
            const setPoint = (key: "title" | "text", text: string) => {
              const points = [0, 1, 2]
                .map((j) =>
                  j === i
                    ? { ...point, [key]: text }
                    : (copy.points[j] ?? { title: "", text: "" }),
                )
                .filter((item) => item.title || item.text);
              onCopy({ ...copy, points });
            };
            return (
              <div key={i} className="flex flex-col gap-1">
                <input
                  value={point.title}
                  maxLength={COPY_LIMITS.pointTitle}
                  onChange={(event) => setPoint("title", event.target.value)}
                  placeholder={`Point ${i + 1}`}
                  aria-label={`Point ${i + 1} title`}
                  className={cn(inputClasses, "h-8")}
                />
                <input
                  value={point.text}
                  maxLength={COPY_LIMITS.pointText}
                  onChange={(event) => setPoint("text", event.target.value)}
                  placeholder="One short sentence"
                  aria-label={`Point ${i + 1} text`}
                  className={cn(inputClasses, "h-8")}
                />
              </div>
            );
          })}
          <span className="text-fg-subtle text-2xs">
            Without points the card shows the body text.
          </span>
        </div>
      ) : null}
    </div>
  );
}
