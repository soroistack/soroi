import type { DesignNode, Token } from "~/features/design/design";
import { ColorInput } from "~/features/editor/components/ColorInput";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { NumberInput } from "~/features/editor/components/NumberInput";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";

export function AppearanceSection({
  node,
  tokens,
}: {
  node: DesignNode;
  tokens: Token[];
}) {
  const store = useEditorStore();
  const { props } = node;
  const box =
    node.type !== "text" && node.type !== "instance" && node.type !== "icon";
  return (
    <InspectorSection title="Appearance">
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="%"
          min={0}
          value={Math.round((props.opacity ?? 1) * 100)}
          onCommit={(value) =>
            updateProps(store, node, {
              opacity: value >= 100 ? undefined : Math.min(100, value) / 100,
            })
          }
        />
        {box && node.type !== "ellipse" ? (
          <NumberInput
            label="R"
            min={0}
            value={props.radius ?? 0}
            onCommit={(radius) =>
              updateProps(store, node, { radius: radius || undefined })
            }
          />
        ) : null}
      </div>
      {box ? (
        <>
          <span className={inspectorLabel}>Fill</span>
          <ColorInput
            label="Fill"
            value={props.fill}
            tokens={tokens}
            onCommit={(fill) => updateProps(store, node, { fill })}
          />
          <span className={inspectorLabel}>Stroke</span>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <ColorInput
                label="Stroke"
                value={props.stroke?.color}
                tokens={tokens}
                onCommit={(color) =>
                  updateProps(store, node, {
                    stroke: color
                      ? { color, width: props.stroke?.width ?? 1 }
                      : undefined,
                  })
                }
              />
            </div>
            {props.stroke ? (
              <NumberInput
                label="W"
                min={0}
                className="w-16"
                value={props.stroke.width}
                onCommit={(width) =>
                  updateProps(store, node, {
                    stroke: { ...props.stroke!, width },
                  })
                }
              />
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className={inspectorLabel}>Shadow</span>
              <select
                className={inspectorInput}
                value={props.shadow ?? ""}
                onChange={(event) =>
                  updateProps(store, node, {
                    shadow: (event.currentTarget.value ||
                      undefined) as DesignNode["props"]["shadow"],
                  })
                }
              >
                <option value="">None</option>
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
              </select>
            </label>
            {node.type === "frame" ? (
              <label className="text-fg-muted flex items-end gap-2 pb-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={props.clip ?? false}
                  onChange={(event) =>
                    updateProps(store, node, {
                      clip: event.currentTarget.checked || undefined,
                    })
                  }
                />
                Clip content
              </label>
            ) : null}
          </div>
        </>
      ) : null}
    </InspectorSection>
  );
}
