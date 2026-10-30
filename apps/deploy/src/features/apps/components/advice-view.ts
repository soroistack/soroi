import type { Advice } from "~/features/apps/server-advice";
import { formatCents } from "~/features/billing/format-money";

export interface AdviceView {
  kind: Advice["kind"];
  tone: "flare" | "ion" | "neutral";
  message: string;
  upgrade: { serverType: string; label: string } | null;
  move: { appId: string; appName: string; label: string } | null;
}

// Signed monthly change, e.g. "+€3.40/mo". The minus sign is U+2212, as in the advice text.
export function formatMonthlyDelta(cents: number) {
  const sign = cents >= 0 ? "+" : "−";
  return `${sign}${formatCents(Math.abs(cents))}/mo`;
}

// The advice banner's text and buttons. The move button needs the app's ID, so it looks the slug up.
export function adviceView(
  advice: Advice,
  apps: readonly { id: string; slug: string; name: string }[],
): AdviceView {
  if (advice.kind === "collecting") {
    return {
      kind: advice.kind,
      tone: "neutral",
      message: advice.message,
      upgrade: null,
      move: null,
    };
  }
  if (advice.kind === "room") {
    return {
      kind: advice.kind,
      tone: "ion",
      message: advice.message,
      upgrade: null,
      move: null,
    };
  }
  const moved = advice.moveApp
    ? apps.find((app) => app.slug === advice.moveApp)
    : undefined;
  return {
    kind: advice.kind,
    tone: "flare",
    message: advice.message,
    upgrade: advice.upgrade
      ? {
          serverType: advice.upgrade.serverType,
          label: `Upgrade to ${advice.upgrade.serverType.toUpperCase()} (${formatMonthlyDelta(advice.upgrade.deltaMonthlyCents)})`,
        }
      : null,
    move: moved
      ? {
          appId: moved.id,
          appName: moved.name,
          label: `Move ${moved.name} to a new server`,
        }
      : null,
  };
}
