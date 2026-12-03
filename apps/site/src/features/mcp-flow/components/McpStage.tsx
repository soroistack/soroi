import { useRef } from "react";
import { AgentTerminal } from "~/features/mcp-flow/components/AgentTerminal";
import { AppTile } from "~/features/mcp-flow/components/AppTile";
import { McpHub } from "~/features/mcp-flow/components/McpHub";
import { flowCalls } from "~/features/mcp-flow/flow-script";
import { useFlowTimeline } from "~/features/mcp-flow/use-flow-timeline";

export function McpStage() {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useFlowTimeline(stage);
  // The timer runs from the first call to the last, sped up to 2 h 10 min of work.
  const timer = {
    minutes: Math.round(
      (130 * Math.max(0, frame.done - 1)) / (flowCalls.length - 1),
    ),
    running: !frame.finished,
  };

  return (
    <div
      ref={stage}
      role="img"
      aria-label="An agent gets one request, starts a timer and uses the Soroi MCP to make a plan in Notes, a screen in Design, issues, a merge request, secrets, translations, a deploy, booking e-mails and ads, then reads the analytics and resolves the first error."
      className="rounded-panel border-line bg-surface shadow-highlight grid gap-0 border p-3 sm:p-5 lg:h-140 lg:grid-cols-[minmax(0,23rem)_9rem_minmax(0,1fr)] lg:p-6"
    >
      <div className="lg:h-full">
        <AgentTerminal frame={frame} />
      </div>
      <McpHub frame={frame} />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:grid-rows-4">
        {flowCalls.map((call, index) => (
          <AppTile
            key={call.app}
            id={call.app}
            timer={timer}
            state={
              frame.fading
                ? "idle"
                : index < frame.done
                  ? "done"
                  : index === frame.active && frame.stage === "work"
                    ? "work"
                    : "idle"
            }
          />
        ))}
      </div>
    </div>
  );
}
