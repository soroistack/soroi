import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import {
  lastChecks,
  ORDER_PAGE,
  ORDER_URL,
} from "~/features/landing/demo-bakery";
import { CheckList } from "~/features/monitors/components/CheckList";
import { StateMark } from "~/features/monitors/components/StateMark";
import { useZone } from "~/features/session/components/use-zone";

const SHOWN = 5;

export function HeroMonitor({ scene }: { scene: HeroScene }) {
  const zone = useZone();
  const down = scene.down > 0 && !scene.back;
  return (
    <div className="mon-monitor flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="text-lg font-medium">{ORDER_PAGE}</span>
          <StateMark state={down ? "down" : "operational"} />
        </p>
        <p className="text-fg-muted truncate font-mono text-sm">
          {ORDER_URL.replace("https://", "")}
        </p>
      </div>
      <div className="mon-checks">
        <CheckList checks={lastChecks(scene.checks, zone, SHOWN)} />
      </div>
      <p
        className={cn(
          "rounded-control bg-state-down/10 px-3 py-2 text-sm transition-opacity duration-150 max-lg:hidden",
          !down && "opacity-0",
        )}
      >
        The server answered 500.
      </p>
    </div>
  );
}
