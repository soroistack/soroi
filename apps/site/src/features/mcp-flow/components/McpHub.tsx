import type { CSSProperties } from "react";
import type { FlowFrame } from "~/features/mcp-flow/flow-timeline";
import { soroiLogo } from "@soroi/suite";
import clsx from "clsx";
import { flowApp } from "~/features/mcp-flow/flow-apps";
import { FLOW_COLUMNS, flowCalls } from "~/features/mcp-flow/flow-script";

const HUB_X = 56;
const HUB_RIGHT = 84;
const WIDTH = 144;
const ROWS = Math.ceil(flowCalls.length / FLOW_COLUMNS);
const HEIGHT = ROWS * 100;
const MID = HEIGHT / 2;

function rowPath(row: number) {
  const y = row * 100 + 50;
  return `M${HUB_RIGHT} ${MID} C ${HUB_RIGHT + 44} ${MID}, ${WIDTH - 44} ${y}, ${WIDTH} ${y}`;
}

export function McpHub({ frame }: { frame: FlowFrame }) {
  const call = frame.active >= 0 ? flowCalls[frame.active] : undefined;
  const accent = call ? flowApp(call.app).accent : undefined;
  const activeRow = Math.floor(frame.active / FLOW_COLUMNS);
  const busy = frame.stage === "travel";

  return (
    <div
      style={{ "--app": accent } as CSSProperties}
      className="relative flex h-28 items-center justify-center lg:h-full lg:justify-start lg:pl-7"
    >
      <span className="bg-line-strong absolute inset-y-0 left-1/2 w-px lg:hidden" />
      {busy && (
        <span
          key={frame.active}
          className="bg-app animate-flow-drop absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full lg:hidden"
        />
      )}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="absolute inset-0 hidden size-full overflow-visible lg:block"
        aria-hidden
      >
        <path
          d={`M0 ${MID} H${HUB_X}`}
          className="stroke-line-strong"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        {Array.from({ length: ROWS }, (_, row) => (
          <path
            key={row}
            d={rowPath(row)}
            fill="none"
            vectorEffect="non-scaling-stroke"
            className={clsx(
              "transition-[stroke] duration-500",
              row === activeRow ? "stroke-app/50" : "stroke-line-strong",
            )}
          />
        ))}
        {busy && (
          <g key={frame.active} className="stroke-app" strokeLinecap="round">
            <path
              d={`M0 ${MID} H${HUB_X}`}
              fill="none"
              pathLength={100}
              strokeDasharray="18 100"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
              className="animate-flow-link"
            />
            <path
              d={rowPath(activeRow)}
              fill="none"
              pathLength={100}
              strokeDasharray="18 100"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
              className="animate-flow-fan"
            />
          </g>
        )}
      </svg>
      <div className="relative flex flex-col items-center">
        <span
          className={clsx(
            "rounded-control bg-surface relative grid size-14 place-items-center transition-shadow duration-300",
            busy ? "ring-app/40 ring-4" : "ring-line ring-1",
          )}
        >
          <img src={soroiLogo} alt="" className="size-10 rounded-lg" />
        </span>
        <span className="bg-surface absolute top-1/2 left-full ml-3 flex -translate-y-1/2 flex-col items-start px-1 whitespace-nowrap lg:top-full lg:left-1/2 lg:mt-2 lg:ml-0 lg:-translate-x-1/2 lg:translate-y-0 lg:items-center">
          <span className="text-xs font-medium">Soroi MCP</span>
          <span className="text-fg-subtle font-mono text-xs">1 connection</span>
        </span>
      </div>
    </div>
  );
}
