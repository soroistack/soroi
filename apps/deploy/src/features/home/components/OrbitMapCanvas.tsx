import type { CSSProperties } from "react";
import type { OrbitLayout } from "~/features/home/components/orbit-map-layout";
import type { OrbitSelection } from "~/features/home/components/orbit-selection";
import {
  LAUNCH_SECONDS,
  orbitPosition,
  shortLabel,
} from "~/features/home/components/orbit-map-layout";
import { OrbitCube } from "~/features/home/components/OrbitCube";
import { OrbitDatabasePlanet } from "~/features/home/components/OrbitDatabasePlanet";
import { OrbitMoon } from "~/features/home/components/OrbitMoon";
import { OrbitPlanet } from "~/features/home/components/OrbitPlanet";
import { cn } from "~/ui/class-names";

const TONES = ["ion", "flare", "danger", "off"] as const;

interface OrbitMapCanvasProps {
  layout: OrbitLayout;
  // Accessible names and the small line under each body, by ID.
  labels: Record<string, { label: string; sublabel: string }>;
  selection: OrbitSelection;
  onSelect: (next: OrbitSelection) => void;
  className?: string;
}

// One drawing of the map. CSS scales the fixed viewBox to the container, so the server render
// is the final size. Rings turn with CSS animations; nothing here runs on a timer.
export function OrbitMapCanvas({
  layout,
  labels,
  selection,
  onSelect,
  className,
}: OrbitMapCanvasProps) {
  const prefix = `orbit-${layout.variant}`;
  const focused = selection.focus;
  const toggle = (id: string) =>
    onSelect(focused === id && !selection.app ? {} : { focus: id });
  const systemClass = (id: string) =>
    cn(
      "transition-opacity duration-200",
      focused &&
        focused !== id &&
        !layout.tethers.some(
          (tether) =>
            (tether.databaseId === focused && tether.serverId === id) ||
            (tether.serverId === focused && tether.databaseId === id),
        ) &&
        "opacity-55",
    );

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className={cn("h-auto w-full overflow-visible", className)}
      style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
      role="group"
      aria-label={`Orbit map: ${layout.planets.length} ${layout.planets.length === 1 ? "server" : "servers"}, ${layout.moons.length} ${layout.moons.length === 1 ? "app" : "apps"}, ${layout.databases.length} managed ${layout.databases.length === 1 ? "database" : "databases"}`}
    >
      <defs>
        {TONES.map((tone) => {
          const color = `var(--color-${tone === "off" ? "fg-subtle" : tone})`;
          return (
            <radialGradient key={tone} id={`${prefix}-glow-${tone}`}>
              <stop offset="0%" stopColor={color} stopOpacity="0.55" />
              <stop offset="45%" stopColor={color} stopOpacity="0.14" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </radialGradient>
          );
        })}
        <radialGradient id={`${prefix}-planet-body`} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="var(--color-raised)" />
          <stop offset="100%" stopColor="var(--color-canvas)" />
        </radialGradient>
      </defs>

      <g aria-hidden className="pointer-events-none">
        {layout.networks.map((span) => (
          <rect
            key={`${span.groupId}-${span.y}`}
            x={span.x}
            y={span.y}
            width={span.width}
            height={span.height}
            rx={18}
            fill="var(--color-ion)"
            fillOpacity="0.025"
            stroke="var(--color-line)"
            strokeDasharray="1 5"
          />
        ))}
        {layout.tethers.map((tether) => (
          <path
            key={`${tether.databaseId}-${tether.serverId}`}
            d={tether.path}
            fill="none"
            stroke="var(--color-flare)"
            strokeOpacity={
              focused === tether.databaseId || focused === tether.serverId
                ? 0.6
                : 0.25
            }
            strokeDasharray="3 4"
          />
        ))}
      </g>

      {layout.planets.map((planet) => {
        const moons = layout.moons.filter(
          (moon) => moon.serverId === planet.id,
        );
        const rings = [...new Set(moons.map((moon) => moon.orbit))];
        const cube = layout.cubes.find((entry) => entry.serverId === planet.id);
        const arcs = layout.diskArcs.filter(
          (arc) => arc.serverId === planet.id,
        );
        return (
          <g
            key={planet.id}
            data-orbit-system
            className={systemClass(planet.id)}
          >
            <OrbitPlanet
              planet={{ ...planet, name: shortLabel(planet.name) }}
              label={labels[planet.id]?.label ?? planet.name}
              sublabel={labels[planet.id]?.sublabel ?? ""}
              selected={focused === planet.id}
              gradientPrefix={prefix}
              onSelect={() => toggle(planet.id)}
            />
            {arcs.map((arc) => (
              <path
                key={arc.id}
                aria-hidden
                d={arc.path}
                fill="none"
                stroke="var(--color-fg-muted)"
                strokeOpacity="0.55"
                strokeWidth={2.5}
                strokeLinecap="round"
                className="pointer-events-none"
              />
            ))}
            {cube ? (
              <g
                aria-hidden
                className="orbit-ring pointer-events-none"
                style={
                  {
                    "--spin": `${cube.period}s`,
                    transformOrigin: `${cube.cx}px ${cube.cy}px`,
                  } as CSSProperties
                }
              >
                <circle
                  cx={cube.cx}
                  cy={cube.cy}
                  r={cube.orbit}
                  fill="none"
                  stroke="var(--color-flare)"
                  strokeOpacity="0.28"
                  strokeDasharray="1 4"
                />
                <OrbitCube {...orbitPosition(cube)} size={cube.size} />
              </g>
            ) : null}
            {rings.map((orbit) => {
              const onRing = moons.filter((moon) => moon.orbit === orbit);
              const period = onRing[0]?.period ?? 60;
              return (
                <g
                  key={orbit}
                  className="orbit-ring"
                  style={
                    {
                      "--spin": `${period}s`,
                      transformOrigin: `${planet.x}px ${planet.y}px`,
                    } as CSSProperties
                  }
                >
                  {onRing.map((moon) =>
                    moon.launch ? (
                      <g key={`launch-${moon.id}`} aria-hidden>
                        <path
                          d={moon.launch}
                          pathLength={100}
                          fill="none"
                          stroke="var(--color-flare)"
                          strokeOpacity="0.55"
                          strokeWidth={1.5}
                          strokeDasharray="2 3"
                          className="hidden motion-reduce:inline"
                        />
                        <g className="motion-reduce:hidden">
                          <path
                            d={moon.launch}
                            pathLength={100}
                            fill="none"
                            stroke="var(--color-flare)"
                            strokeOpacity="0.6"
                            strokeWidth={1.5}
                            strokeLinecap="round"
                            strokeDasharray="18 100"
                            strokeDashoffset={18}
                          >
                            <animate
                              attributeName="stroke-dashoffset"
                              values="18;-100"
                              dur={`${LAUNCH_SECONDS}s`}
                              calcMode="spline"
                              keyTimes="0;1"
                              keySplines="0.16 1 0.3 1"
                              repeatCount="indefinite"
                            />
                          </path>
                          <circle
                            r={2.2}
                            fill="var(--color-flare)"
                            className="drop-shadow-[0_0_4px_var(--color-flare)]"
                          >
                            <animateMotion
                              path={moon.launch}
                              dur={`${LAUNCH_SECONDS}s`}
                              calcMode="spline"
                              keyPoints="0;1"
                              keyTimes="0;1"
                              keySplines="0.16 1 0.3 1"
                              repeatCount="indefinite"
                            />
                          </circle>
                        </g>
                      </g>
                    ) : null,
                  )}
                  {onRing.map((moon) => (
                    <OrbitMoon
                      key={moon.id}
                      moon={moon}
                      label={labels[moon.id]?.label ?? moon.name}
                      selected={selection.app === moon.id}
                      onSelect={() =>
                        onSelect(
                          selection.app === moon.id
                            ? {}
                            : { focus: planet.id, app: moon.id },
                        )
                      }
                    />
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}

      {layout.databases.map((database) => (
        <g
          key={database.id}
          data-orbit-system
          className={systemClass(database.id)}
        >
          <OrbitDatabasePlanet
            database={{ ...database, name: shortLabel(database.name) }}
            label={labels[database.id]?.label ?? database.name}
            sublabel={labels[database.id]?.sublabel ?? ""}
            selected={focused === database.id}
            gradientPrefix={prefix}
            onSelect={() => toggle(database.id)}
          />
        </g>
      ))}
    </svg>
  );
}
