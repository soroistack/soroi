import type { FixState } from "~/features/patching/patching";

// Plain words and a tone per fix state, for the vulnerabilities page and Home.
export const FIX_STATE_VIEW: Record<
  FixState,
  { label: string; text: string; dot: string }
> = {
  patched: { label: "Patched", text: "text-ion", dot: "bg-ion" },
  patching: { label: "Patches itself", text: "text-ion", dot: "bg-ion/50" },
  ready: { label: "Patch ready", text: "text-plasma", dot: "bg-plasma" },
  not_affected: {
    label: "Not affected",
    text: "text-fg-muted",
    dot: "bg-fg-subtle",
  },
  app: { label: "Fix in your app", text: "text-flare", dot: "bg-flare" },
  waiting: {
    label: "Waiting for a fix",
    text: "text-fg-muted",
    dot: "border border-fg-subtle",
  },
  unknown: {
    label: "Not known yet",
    text: "text-fg-subtle",
    dot: "border border-fg-subtle",
  },
};
