import type { ShownState } from "~/features/monitors/states";
import { cn } from "@soroi/ui";
import {
  STATE_BG,
  STATE_TEXT,
} from "~/features/monitors/components/state-colors";
import { STATE_LABELS } from "~/features/monitors/states";

export function StateDot({
  state,
  className,
}: {
  state: ShownState;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-2.5 shrink-0 rounded-full",
        STATE_BG[state],
        className,
      )}
    >
      {state === "down" ? (
        <span className="bg-state-down absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden" />
      ) : null}
    </span>
  );
}

export function StateMark({
  state,
  paused = false,
  className,
}: {
  state: ShownState;
  paused?: boolean;
  className?: string;
}) {
  const shown = paused ? "unknown" : state;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm font-medium",
        STATE_TEXT[shown],
        className,
      )}
    >
      <StateDot state={shown} />
      {paused ? "Paused" : STATE_LABELS[state]}
    </span>
  );
}
