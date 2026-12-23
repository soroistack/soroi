import type { FlowBlock } from "~/features/notes/board";
import { useId } from "react";
import { cn } from "@soroi/ui";
import {
  flowLayout,
  NODE_HEIGHT,
  NODE_WIDTH,
} from "~/features/notes/flow-layout";

// A flow that is narrower than this shares the row with the next block.
const COLUMN_WIDTH = 480;

export function BoardFlow({ block }: { block: FlowBlock }) {
  const arrow = useId();
  const { nodes, links, width, height } = flowLayout(block);
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3",
        width > COLUMN_WIDTH && "@2xl:col-span-2",
      )}
    >
      {block.heading ? (
        <h3 className="text-lg font-semibold wrap-anywhere">{block.heading}</h3>
      ) : null}
      <svg
        viewBox={`-2 -2 ${width + 4} ${height + 4}`}
        className="h-auto w-full"
        style={{ maxWidth: width }}
        role="img"
        aria-label={`${block.heading || "Flow"}: ${nodes.map((node) => node.text).join(", ")}`}
      >
        <defs>
          <marker
            id={arrow}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto"
          >
            <path d="M0 0L8 4L0 8Z" className="fill-fg-subtle" />
          </marker>
        </defs>
        {links.map((link) => (
          <path
            key={link.key}
            d={link.path}
            markerEnd={`url(#${arrow})`}
            className="stroke-fg-subtle fill-none stroke-2"
          />
        ))}
        {nodes.map((node) => (
          <foreignObject
            key={node.id}
            x={node.x}
            y={node.y}
            width={NODE_WIDTH}
            height={NODE_HEIGHT}
          >
            <div className="bg-raised rounded-control flex size-full items-center justify-center p-2 text-center text-sm leading-tight font-medium wrap-anywhere">
              {node.text}
            </div>
          </foreignObject>
        ))}
        {links.map((link) =>
          link.label ? (
            <text
              key={link.key}
              x={link.labelX}
              y={link.labelY - 6}
              textAnchor="middle"
              className="fill-fg-muted stroke-surface stroke-4 text-xs [paint-order:stroke]"
            >
              {link.label}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
