import type { DesignNode } from "~/features/design/design";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { NumberInput } from "~/features/editor/components/NumberInput";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateNode, updateProps } from "~/features/editor/node-updates";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";

type Mode = "fixed" | "fill" | "hug";

export function GeometrySection({
  node,
  parent,
}: {
  node: DesignNode;
  parent: DesignNode | undefined;
}) {
  const store = useEditorStore();
  // Hug and fill sizes come from the canvas, shown greyed out like in Figma.
  const box = useEditor((state) => state.selectionBox);
  const inLayout = Boolean(parent?.props.layout);
  const defaultMode: Mode = node.type === "text" ? "hug" : "fixed";
  const sizing = {
    w: node.props.sizing?.w ?? defaultMode,
    h: node.props.sizing?.h ?? defaultMode,
  };
  const canHug = node.type === "text" || Boolean(node.props.layout);

  function setMode(axis: "w" | "h", mode: Mode) {
    updateProps(store, node, { sizing: { ...sizing, [axis]: mode } });
  }

  return (
    <InspectorSection title={inLayout ? "Size" : "Position and size"}>
      {inLayout ? null : (
        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label="X"
            value={node.x}
            onCommit={(x) => updateNode(store, node, { x })}
          />
          <NumberInput
            label="Y"
            value={node.y}
            onCommit={(y) => updateNode(store, node, { y })}
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="W"
          min={0}
          value={sizing.w === "fixed" ? node.width : undefined}
          placeholder={box ? String(Math.round(box.width)) : undefined}
          onCommit={(width) =>
            store.apply([
              {
                op: "update",
                id: node.id,
                patch: {
                  width,
                  props: { ...node.props, sizing: { ...sizing, w: "fixed" } },
                },
              },
            ])
          }
        />
        <NumberInput
          label="H"
          min={0}
          value={sizing.h === "fixed" ? node.height : undefined}
          placeholder={box ? String(Math.round(box.height)) : undefined}
          onCommit={(height) =>
            store.apply([
              {
                op: "update",
                id: node.id,
                patch: {
                  height,
                  props: { ...node.props, sizing: { ...sizing, h: "fixed" } },
                },
              },
            ])
          }
        />
      </div>
      {inLayout || canHug ? (
        <div className="grid grid-cols-2 gap-2">
          {(["w", "h"] as const).map((axis) => (
            <label key={axis} className="flex flex-col gap-1">
              <span className={inspectorLabel}>
                {axis === "w" ? "Width" : "Height"}
              </span>
              <select
                className={inspectorInput}
                value={sizing[axis]}
                onChange={(event) =>
                  setMode(axis, event.currentTarget.value as Mode)
                }
              >
                <option value="fixed">Fixed</option>
                {canHug ? <option value="hug">Hug contents</option> : null}
                {inLayout ? <option value="fill">Fill container</option> : null}
              </select>
            </label>
          ))}
        </div>
      ) : null}
    </InspectorSection>
  );
}
