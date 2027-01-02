import type { HeroScene } from "~/features/landing/hero-script";
import { Database, Server } from "lucide-react";
import { FarmShop } from "~/features/landing/components/FarmShop";
import { SaunaSite } from "~/features/landing/components/SaunaSite";
import { DEMO_SERVER } from "~/features/landing/demo-deploys";

export function HeroServer({ scene }: { scene: HeroScene }) {
  const both = scene.next === "live";
  return (
    <div className="bg-raised rounded-panel flex min-w-0 flex-col gap-3 p-3 sm:p-4">
      <div className="flex h-8 items-center gap-2 px-1">
        <Server aria-hidden className="text-fg-muted size-4 shrink-0" />
        <span className="font-medium">Your server</span>
        <span className="text-fg-muted font-mono text-xs">{DEMO_SERVER}</span>
        <span className="text-fg-muted ml-auto text-sm">
          {both ? "2 apps" : "1 app"}
        </span>
        <span className="rounded-control border-line-strong text-fg-muted ml-1 inline-flex h-8 items-center gap-2 border border-dashed px-2.5 text-sm">
          <Database aria-hidden className="text-flare size-3.5" />
          Postgres
        </span>
      </div>
      <div className="relative flex flex-1 flex-col">
        <span
          data-sheet="shop"
          className="absolute inset-x-0 -top-4 bottom-0"
        />
        <FarmShop cheese={scene.cheese} />
      </div>
      <div className="relative">
        {both ? null : (
          <p className="rounded-panel border-line-strong text-fg-muted absolute inset-0 grid place-items-center border border-dashed text-sm">
            Room for the next app
          </p>
        )}
        <div
          data-sheet="sauna"
          data-out={both || undefined}
          className="trail-sheet deploy-second"
        >
          <SaunaSite />
        </div>
      </div>
    </div>
  );
}
