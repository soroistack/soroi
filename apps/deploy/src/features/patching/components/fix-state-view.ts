import type { MessageKey } from "~/features/i18n/messages";
import type { FixState } from "~/features/patching/patching";

// Plain words and a tone per fix state, for the vulnerabilities page and Home.
export const FIX_STATE_VIEW: Record<
  FixState,
  { labelKey: MessageKey; text: string; dot: string }
> = {
  patched: {
    labelKey: "patching.fixState.patched",
    text: "text-ion",
    dot: "bg-ion",
  },
  patching: {
    labelKey: "patching.fixState.patchesItself",
    text: "text-ion",
    dot: "bg-ion/50",
  },
  ready: {
    labelKey: "patching.fixState.patchReady",
    text: "text-plasma",
    dot: "bg-plasma",
  },
  not_affected: {
    labelKey: "patching.fixState.notAffected",
    text: "text-fg-muted",
    dot: "bg-fg-subtle",
  },
  app: {
    labelKey: "patching.fixState.fixInYourApp",
    text: "text-flare",
    dot: "bg-flare",
  },
  waiting: {
    labelKey: "patching.fixState.waitingForAFix",
    text: "text-fg-muted",
    dot: "border border-fg-subtle",
  },
  unknown: {
    labelKey: "patching.fixState.notKnownYet",
    text: "text-fg-subtle",
    dot: "border border-fg-subtle",
  },
};
