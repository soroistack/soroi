import type { FlowFrame } from "~/features/mcp-flow/flow-timeline";
import clsx from "clsx";
import { TerminalCall } from "~/features/mcp-flow/components/TerminalCall";
import {
  flowCalls,
  flowDone,
  flowPrompt,
  flowReply,
} from "~/features/mcp-flow/flow-script";

export function AgentTerminal({ frame }: { frame: FlowFrame }) {
  const typing = !frame.sent;
  return (
    <div className="rounded-control border-term-line bg-term text-term-fg shadow-menu flex h-full min-h-0 flex-col overflow-hidden border">
      <div className="border-term-line text-term-muted flex items-center justify-between gap-3 border-b px-4 py-2.5 font-mono text-xs">
        <span>Your agent</span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          soroi MCP
        </span>
      </div>
      <div
        className={clsx(
          "flex flex-1 flex-col gap-3 px-4 py-4 font-mono text-sm transition-opacity duration-500",
          frame.fading && "opacity-0",
        )}
      >
        <p className="flex gap-2 leading-6">
          <span className="text-term-muted select-none">&gt;</span>
          <span className="grid flex-1">
            <span className="invisible col-start-1 row-start-1">
              {flowPrompt}
            </span>
            <span className="col-start-1 row-start-1">
              {flowPrompt.slice(0, frame.typed)}
              {typing && (
                <span className="bg-term-fg animate-flow-caret ml-px inline-block h-4 w-2 translate-y-0.5" />
              )}
            </span>
          </span>
        </p>
        <p
          className={clsx(
            "text-term-muted text-xs transition-opacity duration-300",
            !frame.sent && "opacity-0",
          )}
        >
          {flowReply}
        </p>
        <ul className="flex flex-col gap-1 text-xs">
          {flowCalls.map((call, index) => (
            <TerminalCall
              key={call.app}
              call={call}
              state={
                index < frame.done
                  ? "done"
                  : index === frame.active
                    ? "running"
                    : "hidden"
              }
            />
          ))}
        </ul>
        <p
          className={clsx(
            "mt-auto text-xs leading-5 transition-[opacity,translate] duration-500",
            frame.finished ? "opacity-100" : "translate-y-1 opacity-0",
          )}
        >
          {flowDone}
        </p>
      </div>
    </div>
  );
}
