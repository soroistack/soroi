import { useRef } from "react";
import { AgentTerminal } from "~/features/mcp-flow/components/AgentTerminal";
import { AppTile } from "~/features/mcp-flow/components/AppTile";
import { McpHub } from "~/features/mcp-flow/components/McpHub";
import { flowCalls } from "~/features/mcp-flow/flow-script";
import { useFlowTimeline } from "~/features/mcp-flow/use-flow-timeline";

export function McpStage() {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useFlowTimeline(stage);

  return (
    <div
      ref={stage}
      role="img"
      aria-label="An agent gets one request and uses the Soroi MCP to make a plan in Notes, a screen in Design, issues, a merge request, secrets, translations, a deploy, booking e-mails, error tracking, analytics, ads and a time entry."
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
