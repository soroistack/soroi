import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import { PastIncident } from "~/features/landing/components/PastIncident";
import {
  BAKERY,
  incidentAfter,
  ORDER_PAGE,
  orderPageBars,
  uptimeAfter,
} from "~/features/landing/demo-bakery";
import { STATE_RING } from "~/features/monitors/components/state-colors";
import { StateDot } from "~/features/monitors/components/StateMark";
import { summaryOf } from "~/features/monitors/states";
import { PublicIncidentCard } from "~/features/public/components/PublicIncidentCard";
import { useZone } from "~/features/session/components/use-zone";

const bars = orderPageBars(0).slice(-45);

export function HeroStatusPage({ scene }: { scene: HeroScene }) {
  const zone = useZone();
  const summary = summaryOf([scene.updates > 2 ? "operational" : "down"]);
  const incident = incidentAfter(scene.updates, zone);
  return (
    <div className="rounded-panel bg-raised flex flex-col gap-5 p-5">
      <p className="flex items-baseline justify-between gap-4">
        <span className="font-display text-sm font-medium tracking-tight">
          {BAKERY}
        </span>
        <span className="text-fg-subtle text-caption tabular-nums">
          Updated {scene.clock}
        </span>
      </p>
      <p className="font-display flex items-center gap-4 pl-1.5 text-xl font-medium tracking-tight">
        <StateDot
          state={summary.state}
          className={cn("size-3 ring-6", STATE_RING[summary.state])}
        />
        {summary.text}
      </p>
      {scene.updates > 0 && scene.updates < 3 ? (
        <div key={scene.updates} className="mon-arrive">
          <PublicIncidentCard item={incident} slug="tammepagar" zone={zone} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <p className="flex items-baseline justify-between gap-4">
          <span className="font-medium">{ORDER_PAGE}</span>
          <span className="text-fg-muted text-caption tabular-nums">
            {formatUptime(uptimeAfter(90))}
          </span>
        </p>
        <DayBars bars={bars} size="sm" />
      </div>
      {scene.updates > 2 ? (
        <div className="mon-arrive flex flex-col gap-2">
          <p className="text-fg-muted text-caption font-medium">
            Past incidents
          </p>
          <PastIncident item={incident} zone={zone} />
        </div>
      ) : null}
    </div>
  );
}
