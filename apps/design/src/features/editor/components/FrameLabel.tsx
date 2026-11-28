import type { DesignNode } from "~/features/design/design";
import { Component } from "lucide-react";
import { cn } from "~/ui/class-names";

export function FrameLabel({
  node,
  selected,
}: {
  node: DesignNode;
  selected: boolean;
}) {
  return (
    <div
      data-label-for={node.id}
      className={cn(
        "absolute flex cursor-default items-center gap-1 truncate whitespace-nowrap select-none",
        selected
          ? "text-select"
          : node.props.isComponent
            ? "text-accent"
            : "text-fg-subtle",
      )}
      style={{
        left: node.x,
        top: node.y,
        maxWidth: node.width,
        fontSize: "calc(11px / var(--zoom))",
        transform: "translateY(-120%)",
      }}
    >
      {node.props.isComponent ? (
        <Component style={{ width: "1em", height: "1em" }} />
      ) : null}
      {node.name}
    </div>
  );
}
