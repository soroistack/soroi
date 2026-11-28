import type { DesignNode, Token } from "~/features/design/design";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { resolveTextStyle } from "~/features/design/design";
import { ColorInput } from "~/features/editor/components/ColorInput";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { NumberInput } from "~/features/editor/components/NumberInput";
import { FONT_SUGGESTIONS } from "~/features/editor/font-suggestions";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

const WEIGHTS = [
  [300, "Light"],
  [400, "Regular"],
  [500, "Medium"],
  [600, "Semibold"],
  [700, "Bold"],
  [800, "Extrabold"],
] as const;

const ALIGNS = [
  ["left", AlignLeft],
  ["center", AlignCenter],
  ["right", AlignRight],
] as const;

export function TextSection({
  node,
  tokens,
}: {
  node: DesignNode;
  tokens: Token[];
}) {
  const store = useEditorStore();
  const { props } = node;
  const resolved = resolveTextStyle(node, tokens);
  const styles = tokens.filter((token) => token.kind === "text");

  return (
    <InspectorSection title="Text">
      <textarea
        key={props.content}
        aria-label="Text content"
        defaultValue={props.content ?? ""}
        rows={2}
        className={cn(inspectorInput, "h-auto resize-y py-1.5 leading-snug")}
        onBlur={(event) => {
          if (event.currentTarget.value !== props.content)
            updateProps(store, node, { content: event.currentTarget.value });
        }}
      />
      {styles.length > 0 ? (
        <label className="flex flex-col gap-1">
          <span className={inspectorLabel}>Text style</span>
          <select
            className={cn(inspectorInput, props.textStyle && "text-accent")}
            value={props.textStyle ?? ""}
            onChange={(event) => {
              const textStyle = event.currentTarget.value || undefined;
              // Picking a style clears the local font values, so the style shows through.
              updateProps(
                store,
                node,
                textStyle
                  ? {
                      textStyle,
                      fontFamily: undefined,
                      fontSize: undefined,
                      fontWeight: undefined,
                      lineHeight: undefined,
                      letterSpacing: undefined,
                    }
                  : { textStyle: undefined },
              );
            }}
          >
            <option value="">None</option>
            {styles.map((token) => (
              <option key={token.name} value={token.name}>
                {token.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <input
        key={resolved.fontFamily}
        aria-label="Font family"
        list="kata-fonts"
        defaultValue={resolved.fontFamily}
        className={inspectorInput}
        onBlur={(event) => {
          const fontFamily = event.currentTarget.value.trim();
          if (fontFamily && fontFamily !== resolved.fontFamily)
            updateProps(store, node, { fontFamily });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <datalist id="kata-fonts">
        {FONT_SUGGESTIONS.map((family) => (
          <option key={family} value={family} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Font weight"
          className={inspectorInput}
          value={resolved.fontWeight}
          onChange={(event) =>
            updateProps(store, node, {
              fontWeight: Number(event.currentTarget.value),
            })
          }
        >
          {WEIGHTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <NumberInput
          label="S"
          min={1}
          value={resolved.fontSize}
          onCommit={(fontSize) => updateProps(store, node, { fontSize })}
        />
        <NumberInput
          label="LH"
          min={0.5}
          step={0.05}
          value={resolved.lineHeight}
          onCommit={(lineHeight) => updateProps(store, node, { lineHeight })}
        />
        <NumberInput
          label="LS"
          step={0.005}
          value={resolved.letterSpacing}
          onCommit={(letterSpacing) =>
            updateProps(store, node, { letterSpacing })
          }
        />
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <ColorInput
            label="Text"
            value={props.color}
            tokens={tokens}
            onCommit={(color) => updateProps(store, node, { color })}
          />
        </div>
        <div className="flex gap-0.5">
          {ALIGNS.map(([align, Icon]) => (
            <button
              key={align}
              type="button"
              aria-label={`Align ${align}`}
              aria-pressed={(props.textAlign ?? "left") === align}
              className={cn(
                "rounded-chip grid size-7 cursor-pointer place-items-center",
                (props.textAlign ?? "left") === align
                  ? "bg-select/15 text-select"
                  : "text-fg-muted hover:bg-raised",
              )}
              onClick={() =>
                updateProps(store, node, {
                  textAlign: align === "left" ? undefined : align,
                })
              }
            >
              <Icon className="size-3.5" />
            </button>
          ))}
        </div>
      </div>
    </InspectorSection>
  );
}
