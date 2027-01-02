import type { TravelMode } from "@soroi/map-nav";
import { useState } from "react";
import { DemoMap } from "~/features/landing/components/DemoMap";
import { PinMark } from "~/features/landing/components/PinMark";
import { RouteLine } from "~/features/landing/components/RouteLine";
import { StartMark } from "~/features/landing/components/StartMark";
import { linePath, mapViews, project } from "~/features/landing/demo-map";
import { demoTrips, leavingAt } from "~/features/landing/demo-trips";
import { ModeTabs } from "~/features/map/components/ModeTabs";
import { RouteOption } from "~/features/map/components/RouteOption";
import { RouteSteps } from "~/features/map/components/RouteSteps";

export function ModesDemo() {
  const [mode, setMode] = useState<TravelMode>("bike");
  const [selected, setSelected] = useState(0);
  const [showSteps, setShowSteps] = useState(false);
  const routes = demoTrips.kumu[mode];
  const chosen = routes[selected]!;

  return (
    <div className="map-demo">
      <DemoMap views={mapViews.kumu}>
        {(view) => (
          <>
            {routes.map((route, index) =>
              index === selected ? null : (
                <RouteLine
                  key={`${mode}-${index}`}
                  d={linePath(view, route.coordinates)}
                  other
                />
              ),
            )}
            <g key={`${mode}-${selected}-chosen`} className="map-drawn">
              <RouteLine d={linePath(view, chosen.coordinates)} />
            </g>
            <StartMark at={project(view, chosen.coordinates[0]!)} />
            <PinMark at={project(view, chosen.coordinates.at(-1)!)} />
          </>
        )}
      </DemoMap>
      <div className="map-card map-demo-card">
        <ModeTabs
          modes={["car", "bike", "foot"]}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setSelected(0);
          }}
        />
        <div className="flex flex-col gap-2">
          {routes.map((route, index) => (
            <RouteOption
              key={index}
              route={leavingAt(route)}
              selected={index === selected}
              fastest={index === 0}
              walk={null}
              onSelect={() => setSelected(index)}
            />
          ))}
        </div>
        <button
          type="button"
          aria-expanded={showSteps}
          onClick={() => setShowSteps(!showSteps)}
          className="bg-raised text-fg hover:bg-raised/70 h-10 cursor-pointer rounded-xl px-4 text-sm font-medium transition-colors duration-150"
        >
          {showSteps ? "Hide steps" : "Steps"}
        </button>
        {showSteps ? (
          <div
            tabIndex={0}
            role="region"
            aria-label="Steps"
            className="max-h-72 overflow-y-auto"
          >
            <RouteSteps route={chosen} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
