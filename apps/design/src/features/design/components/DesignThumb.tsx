import type { DesignNode } from "~/features/design/design";
import type { DocIndex } from "~/features/design/doc-index";
import { NodeView } from "~/features/design/components/NodeView";

// A layer drawn at a fixed width. The scale comes from the data, so the server renders it at its final size.
export function DesignThumb({
  node,
  index,
  maxWidth,
  maxHeight,
}: {
  node: DesignNode;
  index: DocIndex;
  maxWidth: number;
  maxHeight: number;
}) {
  const scale = Math.min(
    1,
    maxWidth / Math.max(1, node.width),
    maxHeight / Math.max(1, node.height),
  );
  return (
    <div
      className="relative overflow-hidden"
      style={{ width: node.width * scale, height: node.height * scale }}
    >
      <div
        className="pointer-events-none absolute top-0 left-0"
        style={{
          width: node.width,
          height: node.height,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        <NodeView
          node={{ ...node, x: 0, y: 0 }}
          parent={undefined}
          index={index}
        />
      </div>
    </div>
  );
}
