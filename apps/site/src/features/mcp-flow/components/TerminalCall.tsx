import type { CSSProperties } from "react";
import type { FlowCall } from "~/features/mcp-flow/flow-script";
import clsx from "clsx";
import { Check, LoaderCircle } from "lucide-react";
import { flowApp } from "~/features/mcp-flow/flow-apps";

export function TerminalCall({
  call,
  state,
}: {
  call: FlowCall;
  state: "hidden" | "running" | "done";
}) {
  return (
    <li
      style={{ "--app": flowApp(call.app).accent } as CSSProperties}
      className={clsx(
        "flex items-center gap-2 leading-5 transition-[opacity,translate] duration-300",
        state === "hidden" && "-translate-x-1 opacity-0",
      )}
    >
      {state === "done" ? (
        <Check className="text-app size-3.5 shrink-0" strokeWidth={2.5} />
      ) : (
        <LoaderCircle className="text-term-muted size-3.5 shrink-0 animate-spin" />
      )}
      <span className="truncate">
        <span className="text-app">{call.app}</span>
        <span className={state === "done" ? "text-term-muted" : ""}>
          _{call.tool}
        </span>
      </span>
    </li>
  );
}
