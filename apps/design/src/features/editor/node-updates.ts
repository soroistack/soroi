import type { DesignNode, NodeProps } from "~/features/design/design";
import type { EditorStore } from "~/features/editor/editor-store";

export function updateNode(
  store: EditorStore,
  node: DesignNode,
  patch: Partial<Omit<DesignNode, "id" | "props">>,
) {
  store.apply([{ op: "update", id: node.id, patch }]);
}

// Merges into the node's props. An undefined value removes the prop.
export function updateProps(
  store: EditorStore,
  node: DesignNode,
  patch: Partial<NodeProps>,
) {
  const props: Record<string, unknown> = { ...node.props };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete props[key];
    else props[key] = value;
  }
  store.apply([
    { op: "update", id: node.id, patch: { props: props as NodeProps } },
  ]);
}
