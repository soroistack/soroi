import type { HeroScene } from "~/features/landing/hero-script";
import { DayBars } from "~/features/history/components/DayBars";
import {
  BAKERY,
  ORDER_PAGE,
  ORDER_URL,
  orderPageBars,
} from "~/features/landing/demo-bakery";
import { StateMark } from "~/features/monitors/components/StateMark";
import { summaryOf } from "~/features/monitors/states";

export function HeroUptime({ scene }: { scene: HeroScene }) {
  const broke = scene.events > 1;
  const state = broke && !scene.fixed ? "down" : "operational";
  return (
    <div className="rounded-panel bg-raised flex flex-col gap-6 p-5">
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-medium">{ORDER_PAGE}</span>
          <StateMark state={state} />
        </p>
        <p className="text-fg-muted truncate font-mono text-sm">
          {ORDER_URL.replace("https://", "")}
        </p>
      </div>
      <DayBars bars={orderPageBars(0, broke).slice(-45)} size="sm" />
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="text-fg-muted">{BAKERY} status page</span>
        <span>{summaryOf([state]).text}</span>
      </p>
    </div>
  );
}
