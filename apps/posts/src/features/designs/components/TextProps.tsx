import type { CopyInput } from "~/features/copies/copy";
import type { Bind, TextNode } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { cn, inputClasses } from "@soroi/ui";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { BIND_LABELS, editableBind, textFor } from "~/features/designs/bind";
import { ColorInput } from "~/features/designs/components/ColorInput";
import { FontSelect } from "~/features/designs/components/FontSelect";
import { NumberField } from "~/features/designs/components/NumberField";
import { BINDS } from "~/features/designs/spec";

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const ALIGNS = [
  { value: "left", label: "Align left", Icon: AlignLeft },
  { value: "center", label: "Align center", Icon: AlignCenter },
  { value: "right", label: "Align right", Icon: AlignRight },
] as const;

// Text settings. Bound text edits the picked copy, so every design that shows it changes.
export function TextProps({
  node,
  size,
  copy,
  brand,
  language,
  palette,
  onNode,
  onSize,
  onText,
}: {
  node: TextNode;
  // Font size in the size being edited.
  size: number;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  palette: string[];
  onNode: (patch: Partial<TextNode>) => void;
  onSize: (size: number) => void;
  onText: (text: string) => void;
}) {
  const text = textFor(node, copy, brand, language);
  const locked = node.bind !== null && !editableBind(node.bind);
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Text</span>
        <textarea
          key={`${node.id}:${text}`}
          defaultValue={text}
          rows={3}
          readOnly={locked}
          onBlur={(event) => {
            if (event.currentTarget.value !== text)
              onText(event.currentTarget.value);
          }}
          className={cn(
            inputClasses,
            "resize-y py-1.5",
            locked && "opacity-70",
          )}
        />
        <span className="text-fg-subtle text-2xs">
          {node.bind === "brand"
            ? "The brand of the post. Change it in the post."
            : node.bind === "footer"
              ? "The footer of the design language."
              : node.bind
                ? `The ${BIND_LABELS[node.bind].toLowerCase()} of the picked copy: it changes on every design that shows it.`
                : "Double-click the text on the canvas to type there."}
        </span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Text comes from</span>
        <select
          value={node.bind ?? ""}
          onChange={(event) =>
            onNode({ bind: (event.target.value || null) as Bind | null })
          }
          className={cn(inputClasses, "h-9")}
        >
          <option value="">This element only</option>
          {BINDS.map((bind) => (
            <option key={bind} value={bind}>
              {BIND_LABELS[bind]}
            </option>
          ))}
        </select>
      </label>
      <FontSelect
        value={node.font}
        language={language}
        onChange={(font) => onNode({ font })}
      />
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Size"
          value={size}
          min={4}
          max={600}
          onChange={onSize}
        />
        <label className="flex flex-col gap-1">
          <span className="text-fg-subtle text-caption">Weight</span>
          <select
            value={node.weight}
            onChange={(event) => onNode({ weight: Number(event.target.value) })}
            className={cn(inputClasses, "h-8")}
          >
            {WEIGHTS.map((weight) => (
              <option key={weight} value={weight}>
                {weight}
              </option>
            ))}
          </select>
        </label>
        <NumberField
          label="Line height"
          value={node.lineHeight}
          step={0.05}
          min={0.6}
          max={3}
          onChange={(lineHeight) => onNode({ lineHeight })}
        />
        <NumberField
          label="Letter spacing"
          value={node.letterSpacing}
          step={0.01}
          min={-0.2}
          max={0.5}
          onChange={(letterSpacing) => onNode({ letterSpacing })}
        />
      </div>
      <div className="flex items-center gap-3">
        <div
          role="radiogroup"
          aria-label="Alignment"
          className="border-line rounded-control flex border p-0.5"
        >
          {ALIGNS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={node.align === value}
              aria-label={label}
              title={label}
              onClick={() => onNode({ align: value })}
              className={cn(
                "rounded-chip flex size-7 cursor-pointer items-center justify-center",
                node.align === value
                  ? "bg-raised text-fg"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={node.uppercase}
            onChange={(event) => onNode({ uppercase: event.target.checked })}
            className="accent-accent size-4"
          />
          Uppercase
        </label>
      </div>
      <ColorInput
        label="Color"
        value={node.color}
        language={language}
        palette={palette}
        onChange={(color) => onNode({ color: color ?? "$ink" })}
      />
      <ColorInput
        label="Second line color"
        value={node.line2Color}
        language={language}
        palette={palette}
        allowNone
        onChange={(line2Color) => onNode({ line2Color })}
      />
    </div>
  );
}
