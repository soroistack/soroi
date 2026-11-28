import type { DesignNode, Token } from "~/features/design/design";
import { ColorInput } from "~/features/editor/components/ColorInput";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { NumberInput } from "~/features/editor/components/NumberInput";
import { inspectorInput } from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";

export function IconSection({
  node,
  tokens,
}: {
  node: DesignNode;
  tokens: Token[];
}) {
  const store = useEditorStore();
  return (
    <InspectorSection title="Icon">
      <input
        key={node.props.icon}
        aria-label="Icon name"
        defaultValue={node.props.icon ?? ""}
        className={`${inspectorInput} font-mono`}
        onBlur={(event) => {
          const icon = event.currentTarget.value.trim();
          if (icon && icon !== node.props.icon)
            store.apply([
              {
                op: "update",
                id: node.id,
                patch: { name: icon, props: { ...node.props, icon } },
              },
            ]);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="Px"
          min={8}
          value={node.width}
          onCommit={(size) =>
            store.apply([
              {
                op: "update",
                id: node.id,
                patch: { width: size, height: size },
              },
            ])
          }
        />
        <NumberInput
          label="Wt"
          min={0.5}
          step={0.25}
          value={node.props.strokeWidth ?? 2}
          onCommit={(strokeWidth) => updateProps(store, node, { strokeWidth })}
        />
      </div>
      <ColorInput
        label="Icon"
        value={node.props.color}
        tokens={tokens}
        onCommit={(color) => updateProps(store, node, { color })}
      />
    </InspectorSection>
  );
}
