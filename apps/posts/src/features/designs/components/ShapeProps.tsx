import type { ShapeNode } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { cn } from "@soroi/ui";
import { ColorInput } from "~/features/designs/components/ColorInput";
import { NumberField } from "~/features/designs/components/NumberField";
import { resolveRadius } from "~/features/designs/tokens";

export function ShapeProps({
  node,
  language,
  palette,
  onNode,
}: {
  node: ShapeNode;
  language: Language | null;
  palette: string[];
  onNode: (patch: Partial<ShapeNode>) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="Shape"
        className="border-line rounded-control flex border p-0.5"
      >
        {(["rect", "ellipse"] as const).map((shape) => (
          <button
            key={shape}
            type="button"
            role="radio"
            aria-checked={node.shape === shape}
            onClick={() => onNode({ shape })}
            className={cn(
              "rounded-chip text-caption h-7 flex-1 cursor-pointer",
              node.shape === shape
                ? "bg-raised text-fg"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {shape === "rect" ? "Box" : "Circle"}
          </button>
        ))}
      </div>
      <ColorInput
        label="Fill"
        value={node.fill}
        language={language}
        palette={palette}
        allowNone
        onChange={(fill) => onNode({ fill })}
      />
      {node.shape === "rect" ? (
        <div className="flex flex-col gap-2">
          <NumberField
            label="Corners"
            value={resolveRadius(node.radius, language)}
            min={0}
            max={2000}
            onChange={(radius) => onNode({ radius })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={node.radius === "$radius"}
              onChange={(event) =>
                onNode({
                  radius: event.target.checked
                    ? "$radius"
                    : resolveRadius(node.radius, language),
                })
              }
              className="accent-accent size-4"
            />
            Corners of the design language
          </label>
        </div>
      ) : null}
      <ColorInput
        label="Outline"
        value={node.stroke}
        language={language}
        palette={palette}
        allowNone
        onChange={(stroke) =>
          onNode({
            stroke,
            strokeWidth:
              stroke && node.strokeWidth === 0 ? 4 : node.strokeWidth,
          })
        }
      />
      {node.stroke ? (
        <NumberField
          label="Outline width"
          value={node.strokeWidth}
          min={0}
          max={200}
          onChange={(strokeWidth) => onNode({ strokeWidth })}
        />
      ) : null}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={node.fit}
          onChange={(event) => onNode({ fit: event.target.checked })}
          className="accent-accent mt-0.5 size-4"
        />
        <span>
          Cover the whole canvas
          <span className="text-fg-subtle text-2xs block">
            In every size, like a background panel.
          </span>
        </span>
      </label>
    </div>
  );
}
