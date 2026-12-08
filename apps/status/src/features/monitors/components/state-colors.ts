import type { DayState } from "~/features/history/days";
import type { ShownState } from "~/features/monitors/states";

export const STATE_BG: Record<ShownState | DayState, string> = {
  operational: "bg-state-ok",
  degraded: "bg-state-warn",
  down: "bg-state-down",
  maintenance: "bg-state-maint",
  unknown: "bg-state-none",
  none: "bg-state-none",
};

export const STATE_TEXT: Record<ShownState, string> = {
  operational: "text-state-ok",
  degraded: "text-state-warn",
  down: "text-state-down",
  maintenance: "text-state-maint",
  unknown: "text-fg-subtle",
};
