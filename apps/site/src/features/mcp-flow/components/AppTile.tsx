import type { CSSProperties } from "react";
import type { FlowTimer } from "~/features/mcp-flow/components/TileResult";
import clsx from "clsx";
import { Check } from "lucide-react";
import { TileResult } from "~/features/mcp-flow/components/TileResult";
import { flowApp } from "~/features/mcp-flow/flow-apps";

export type TileState = "idle" | "work" | "done";

export function AppTile({
  id,
  state,
  timer,
}: {
  id: string;
  state: TileState;
  timer: FlowTimer;
}) {
  const app = flowApp(id);
  return (
    <div
      style={{ "--app": app.accent } as CSSProperties}
      className={clsx(
        "rounded-control bg-canvas relative flex min-h-0 flex-col gap-2 overflow-hidden border p-3 transition-[border-color,box-shadow] duration-500",
        state === "idle" && "border-line",
        state === "work" && "border-app/70",
        state === "done" && "border-app/45 ring-app/10 ring-4",
      )}
    >
      {state === "work" && (
        <span className="via-app/15 animate-flow-shimmer absolute inset-0 bg-linear-to-r from-transparent to-transparent" />
      )}
      <div className="relative flex items-center gap-2">
        {app.Icon ? (
          <span
            className={clsx(
              "bg-term text-app grid size-5 place-items-center rounded-md transition-[opacity,filter] duration-500",
              state === "idle" && "opacity-50 grayscale",
            )}
          >
            <app.Icon className="size-3" strokeWidth={2.25} />
          </span>
        ) : (
          <img
            src={app.logo}
            alt=""
            className={clsx(
              "size-5 rounded-md transition-[opacity,filter] duration-500",
              state === "idle" && "opacity-50 grayscale",
            )}
          />
        )}
        <span
          className={clsx(
            "min-w-0 flex-1 truncate text-sm font-medium transition-colors duration-500",
            state === "idle" && "text-fg-subtle",
          )}
        >
          {app.shortName}
        </span>
        {state === "work" && (
          <span className="bg-app size-1.5 animate-pulse rounded-full" />
        )}
        {state === "done" && (
          <Check className="text-app size-3.5" strokeWidth={2.5} />
        )}
      </div>
      <div
        className={clsx(
          "relative min-h-0 transition-[opacity,translate] duration-500",
          state === "done" ? "opacity-100" : "translate-y-1 opacity-0",
        )}
      >
        <TileResult id={id} shown={state === "done"} timer={timer} />
      </div>
    </div>
  );
}
