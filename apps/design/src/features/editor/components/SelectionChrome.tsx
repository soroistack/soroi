import type { DesignNode } from "~/features/design/design";

const HANDLES = [
  { id: "nw", style: { left: 0, top: 0 }, cursor: "nwse-resize" },
  { id: "n", style: { left: "50%", top: 0 }, cursor: "ns-resize" },
  { id: "ne", style: { left: "100%", top: 0 }, cursor: "nesw-resize" },
  { id: "e", style: { left: "100%", top: "50%" }, cursor: "ew-resize" },
  { id: "se", style: { left: "100%", top: "100%" }, cursor: "nwse-resize" },
  { id: "s", style: { left: "50%", top: "100%" }, cursor: "ns-resize" },
  { id: "sw", style: { left: 0, top: "100%" }, cursor: "nesw-resize" },
  { id: "w", style: { left: 0, top: "50%" }, cursor: "ew-resize" },
] as const;

export function SelectionChrome({
  node,
  handles,
}: {
  node: DesignNode;
  handles: boolean;
}) {
  return (
    <div
      data-handle-owner={node.id}
      className="pointer-events-none absolute inset-0 z-10"
      style={{ outline: "calc(1.5px / var(--zoom)) solid var(--select)" }}
    >
      {handles
        ? HANDLES.map((handle) => (
            <span
              key={handle.id}
              data-handle={handle.id}
              className="bg-surface pointer-events-auto absolute -translate-1/2"
              style={{
                ...handle.style,
                width: "calc(8px / var(--zoom))",
                height: "calc(8px / var(--zoom))",
                border: "calc(1.5px / var(--zoom)) solid var(--select)",
                cursor: handle.cursor,
              }}
            />
          ))
        : null}
    </div>
  );
}
