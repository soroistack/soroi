import type { DesignNode, Layout } from "~/features/design/design";
import { ArrowDown, ArrowRight, Minus, Plus } from "lucide-react";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { NumberInput } from "~/features/editor/components/NumberInput";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

const DEFAULT_LAYOUT: Layout = {
  mode: "column",
  gap: 8,
  padding: [16, 16, 16, 16],
  align: "start",
  justify: "start",
  wrap: false,
};

export function AutoLayoutSection({ node }: { node: DesignNode }) {
  const store = useEditorStore();
  const layout = node.props.layout;
  const set = (patch: Partial<Layout>) =>
    updateProps(store, node, {
      layout: { ...(layout ?? DEFAULT_LAYOUT), ...patch },
    });

  return (
    <InspectorSection
      title="Auto layout"
      action={
        <button
          type="button"
          aria-label={layout ? "Remove auto layout" : "Add auto layout"}
          title={
            layout
              ? "Remove auto layout (Shift+A)"
              : "Add auto layout (Shift+A)"
          }
          className="text-fg-muted hover:bg-raised hover:text-fg rounded-chip grid size-6 cursor-pointer place-items-center"
          onClick={() =>
            updateProps(store, node, {
              layout: layout ? undefined : DEFAULT_LAYOUT,
            })
          }
        >
          {layout ? (
            <Minus className="size-3.5" />
          ) : (
            <Plus className="size-3.5" />
          )}
        </button>
      }
    >
      {layout ? (
        <>
          <div className="flex gap-1">
            {(["column", "row"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={layout.mode === mode}
                aria-label={mode === "row" ? "Horizontal" : "Vertical"}
                className={cn(
                  "rounded-chip grid h-7 flex-1 cursor-pointer place-items-center transition-colors",
                  layout.mode === mode
                    ? "bg-select/15 text-select"
                    : "bg-raised/70 text-fg-muted hover:text-fg",
                )}
                onClick={() => set({ mode })}
              >
                {mode === "row" ? (
                  <ArrowRight className="size-3.5" />
                ) : (
                  <ArrowDown className="size-3.5" />
                )}
              </button>
            ))}
            <NumberInput
              label="G"
              min={0}
              value={layout.gap}
              onCommit={(gap) => set({ gap })}
              className="flex-1"
            />
          </div>
          <span className={inspectorLabel}>
            Padding: top, right, bottom, left
          </span>
          <div className="grid grid-cols-4 gap-1">
            {layout.padding.map((value, index) => (
              <NumberInput
                key={["T", "R", "B", "L"][index]}
                label={["T", "R", "B", "L"][index]!}
                min={0}
                value={value}
                onCommit={(next) => {
                  const padding = [...layout.padding] as Layout["padding"];
                  padding[index] = next;
                  set({ padding });
                }}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className={inspectorLabel}>Align</span>
              <select
                className={inspectorInput}
                value={layout.align}
                onChange={(event) =>
                  set({ align: event.currentTarget.value as Layout["align"] })
                }
              >
                <option value="start">Start</option>
                <option value="center">Center</option>
                <option value="end">End</option>
                <option value="stretch">Stretch</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={inspectorLabel}>Distribute</span>
              <select
                className={inspectorInput}
                value={layout.justify}
                onChange={(event) =>
                  set({
                    justify: event.currentTarget.value as Layout["justify"],
                  })
                }
              >
                <option value="start">Packed start</option>
                <option value="center">Packed center</option>
                <option value="end">Packed end</option>
                <option value="between">Space between</option>
              </select>
            </label>
          </div>
          <label className="text-fg-muted flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={layout.wrap}
              onChange={(event) => set({ wrap: event.currentTarget.checked })}
            />
            Wrap
          </label>
        </>
      ) : null}
    </InspectorSection>
  );
}
