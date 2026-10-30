import type { KeyboardEvent, PointerEvent } from "react";
import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { Moon } from "~/features/home/components/orbit-map-layout";
import type { OrbitTooltipContent } from "~/features/home/components/OrbitTooltip";
import type { ResourceStatus } from "~/ui/resource-status";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useReducedMotion } from "motion/react";
import { appStateLabel } from "~/features/apps/components/app-status";
import { LaunchPad } from "~/features/home/components/LaunchPad";
import { orbitInputOf } from "~/features/home/components/orbit-input";
import {
  launchPosition,
  layoutOrbitMap,
  moonPosition,
} from "~/features/home/components/orbit-map-layout";
import { OrbitPlanet } from "~/features/home/components/OrbitPlanet";
import { OrbitTooltip } from "~/features/home/components/OrbitTooltip";
import { useElementWidth } from "~/features/home/components/use-element-width";
import { useOrbitClock } from "~/features/home/components/use-orbit-clock";
import { setupDotStatus, SETUP_STATUS_LABELS } from "~/features/home/home";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { RESOURCE_STATUSES } from "~/ui/resource-status";

const MOON_COLORS = {
  live: "var(--color-ion)",
  deploying: "var(--color-flare)",
  failed: "var(--color-danger)",
  idle: "var(--color-fg-subtle)",
} as const;

const MOON_DOTS: Record<Moon["state"], ResourceStatus> = {
  live: "running",
  deploying: "starting",
  failed: "error",
  idle: "off",
};

// Trail points behind a launch, in seconds.
const TRAIL = [0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.24];

interface Target {
  kind: "server" | "app" | "database";
  id: string;
}

function percent(value: number | null | undefined) {
  return value === null || value === undefined
    ? "no live data"
    : `CPU ${Math.round(value)}%`;
}

// The user's stack as a small solar system. Servers are planets sized by memory and lit by
// CPU, apps orbit them as moons, databases are satellites tied to their private network.
export function OrbitMap({ stack }: { stack: StackOverview }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion() ?? false;
  const container = useRef<HTMLDivElement>(null);
  const width = useElementWidth(container, 560);
  const layout = useMemo(
    () =>
      layoutOrbitMap(orbitInputOf(stack), {
        width,
        maxColumns: width < 520 ? 2 : 4,
      }),
    [stack, width],
  );
  const moonRefs = useRef(new Map<string, SVGGElement>());
  const rocketRefs = useRef(new Map<string, SVGCircleElement>());
  const trailRefs = useRef(new Map<string, SVGPathElement>());
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<Target | null>(null);
  const touched = useRef(false);
  const planetOf = useMemo(
    () => new Map(layout.planets.map((planet) => [planet.id, planet])),
    [layout],
  );

  useOrbitClock(
    container,
    (time) => {
      for (const moon of layout.moons) {
        const at = moonPosition(moon, time);
        moonRefs.current
          .get(moon.id)
          ?.setAttribute("transform", `translate(${at.x} ${at.y})`);
        if (moon.state === "deploying") {
          const planetR = planetOf.get(moon.serverId)?.r ?? 0;
          const head = launchPosition(moon, planetR, time);
          rocketRefs.current.get(moon.id)?.setAttribute("cx", String(head.x));
          rocketRefs.current.get(moon.id)?.setAttribute("cy", String(head.y));
          const points = TRAIL.filter((lag) => lag <= head.progress * 2.4).map(
            (lag) => launchPosition(moon, planetR, time - lag),
          );
          trailRefs.current
            .get(moon.id)
            ?.setAttribute(
              "d",
              points
                .map(
                  (p, i) =>
                    `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
                )
                .join(" "),
            );
        }
        if (hovered?.kind === "app" && hovered.id === moon.id) {
          tooltipRef.current?.style.setProperty(
            "transform",
            `translate(${at.x}px, ${at.y - moon.r}px)`,
          );
        }
      }
    },
    !reduced && layout.moons.length > 0,
  );

  if (layout.planets.length === 0) {
    return (
      <div ref={container} className="h-full w-full">
        <LaunchPad />
      </div>
    );
  }

  function open(target: Target) {
    if (target.kind === "server") {
      void navigate({
        to: "/servers/$serverId",
        params: { serverId: target.id },
      });
    } else if (target.kind === "app") {
      void navigate({ to: "/apps/$appId", params: { appId: target.id } });
    } else {
      void navigate({
        to: "/databases/$databaseId",
        params: { databaseId: target.id },
      });
    }
  }

  // A tap first shows what it is. A second tap, or a click, opens it.
  function activate(target: Target) {
    if (
      touched.current &&
      (hovered?.kind !== target.kind || hovered.id !== target.id)
    ) {
      setHovered(target);
      return;
    }
    open(target);
  }

  function interactive(target: Target, label: string) {
    return {
      role: "link",
      tabIndex: 0,
      "aria-label": label,
      className: "cursor-pointer outline-none",
      onPointerDown: (event: PointerEvent) => {
        touched.current = event.pointerType === "touch";
      },
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== "touch") setHovered(target);
      },
      onPointerLeave: () => setHovered(null),
      onFocus: () => setHovered(target),
      onBlur: () => setHovered(null),
      onClick: () => activate(target),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open(target);
        }
      },
    };
  }

  function tooltipFor(
    target: Target | null,
  ): { content: OrbitTooltipContent; x: number; y: number } | null {
    if (!target) return null;
    if (target.kind === "server") {
      const planet = planetOf.get(target.id);
      const server = stack.servers.find((entry) => entry.id === target.id);
      if (!planet || !server) return null;
      const dot = setupDotStatus("servers", server.status);
      const apps = layout.moons.filter((moon) => moon.serverId === server.id);
      return {
        x: planet.x,
        y: planet.y - planet.r,
        content: {
          kind: `Server · ${server.serverType.name.toUpperCase()}`,
          name: server.name,
          status: dot,
          statusLabel:
            SERVER_STATUS_LABELS[server.status] ?? RESOURCE_STATUSES[dot].label,
          detail: `${percent(server.appServer?.cpuPercent)} · ${apps.length} ${apps.length === 1 ? "app" : "apps"}`,
        },
      };
    }
    if (target.kind === "app") {
      const moon = layout.moons.find((entry) => entry.id === target.id);
      const app = stack.apps.find((entry) => entry.id === target.id);
      if (!moon || !app) return null;
      // The animation frame moves the tooltip with the moon from here.
      const at = moonPosition(moon, 0);
      return {
        x: at.x,
        y: at.y - moon.r,
        content: {
          kind: "App",
          name: app.name,
          status: MOON_DOTS[moon.state],
          statusLabel: appStateLabel(app),
          detail: percent(app.live?.cpuPercent),
        },
      };
    }
    const satellite = layout.satellites.find((entry) => entry.id === target.id);
    const database = stack.databases.find((entry) => entry.id === target.id);
    if (!satellite || !database) return null;
    const dot = setupDotStatus("databases", database.status);
    return {
      x: satellite.x,
      y: satellite.y - satellite.size,
      content: {
        kind: "Postgres database",
        name: database.name,
        status: dot,
        statusLabel:
          SETUP_STATUS_LABELS[database.status] ?? RESOURCE_STATUSES[dot].label,
        detail:
          satellite.links.length > 0
            ? `Private network with ${satellite.links.length} ${satellite.links.length === 1 ? "server" : "servers"}`
            : "Not linked to a server",
      },
    };
  }

  const tooltip = tooltipFor(hovered);

  return (
    <div ref={container} className="relative w-full">
      <svg
        role="group"
        aria-label={`Orbit map: ${layout.planets.length} servers, ${layout.moons.length} apps, ${layout.satellites.length} databases`}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width="100%"
        className="block h-auto overflow-visible"
      >
        <defs>
          {(["ion", "flare", "danger", "off"] as const).map((tone) => (
            <radialGradient key={tone} id={`orbit-glow-${tone}`}>
              <stop
                offset="0%"
                stopColor={`var(--color-${tone === "off" ? "fg-subtle" : tone})`}
                stopOpacity="0.55"
              />
              <stop
                offset="45%"
                stopColor={`var(--color-${tone === "off" ? "fg-subtle" : tone})`}
                stopOpacity="0.14"
              />
              <stop
                offset="100%"
                stopColor={`var(--color-${tone === "off" ? "fg-subtle" : tone})`}
                stopOpacity="0"
              />
            </radialGradient>
          ))}
          <radialGradient id="orbit-planet-body" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="var(--color-raised)" />
            <stop offset="100%" stopColor="var(--color-canvas)" />
          </radialGradient>
        </defs>

        {layout.satellites.flatMap((satellite) =>
          satellite.links.map((link) => (
            <path
              key={`${satellite.id}-${link.serverId}`}
              d={link.path}
              fill="none"
              stroke="var(--color-flare)"
              strokeOpacity={
                hovered?.id === satellite.id || hovered?.id === link.serverId
                  ? 0.7
                  : 0.28
              }
              strokeDasharray="3 4"
              className="transition-[stroke-opacity] duration-150"
            />
          )),
        )}

        {layout.planets.map((planet) => {
          const server = stack.servers.find((entry) => entry.id === planet.id);
          return (
            <g
              key={planet.id}
              {...interactive(
                { kind: "server", id: planet.id },
                `Server ${planet.name}`,
              )}
            >
              <OrbitPlanet
                planet={planet}
                cpuLabel={
                  server?.appServer?.cpuPercent != null
                    ? `${Math.round(server.appServer.cpuPercent)}% CPU`
                    : (server?.serverType.name.toUpperCase() ?? "")
                }
                highlighted={hovered?.id === planet.id}
              />
            </g>
          );
        })}

        {layout.moons.map((moon) =>
          moon.state === "deploying" ? (
            <g key={`launch-${moon.id}`} aria-hidden>
              <path
                ref={(node) => {
                  if (node) trailRefs.current.set(moon.id, node);
                  else trailRefs.current.delete(moon.id);
                }}
                d={
                  reduced
                    ? (() => {
                        const r = planetOf.get(moon.serverId)?.r ?? 0;
                        const a = launchPosition(moon, r, 0.6);
                        const b = launchPosition(moon, r, 1.5);
                        return `M${a.x} ${a.y} L${b.x} ${b.y}`;
                      })()
                    : ""
                }
                fill="none"
                stroke="var(--color-flare)"
                strokeOpacity="0.55"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray={reduced ? "2 3" : undefined}
              />
              <circle
                ref={(node) => {
                  if (node) rocketRefs.current.set(moon.id, node);
                  else rocketRefs.current.delete(moon.id);
                }}
                r={2.2}
                cx={
                  launchPosition(moon, planetOf.get(moon.serverId)?.r ?? 0, 1.5)
                    .x
                }
                cy={
                  launchPosition(moon, planetOf.get(moon.serverId)?.r ?? 0, 1.5)
                    .y
                }
                fill="var(--color-flare)"
                className="drop-shadow-[0_0_4px_var(--color-flare)]"
              />
            </g>
          ) : null,
        )}

        {layout.moons.map((moon) => {
          const start = moonPosition(moon, 0);
          return (
            <g
              key={moon.id}
              ref={(node) => {
                if (node) moonRefs.current.set(moon.id, node);
                else moonRefs.current.delete(moon.id);
              }}
              transform={`translate(${start.x} ${start.y})`}
              {...interactive({ kind: "app", id: moon.id }, `App ${moon.name}`)}
            >
              <circle r={Math.max(moon.r + 6, 11)} fill="transparent" />
              {moon.state === "failed" ? (
                <>
                  <circle
                    r={moon.r + 3}
                    fill="none"
                    stroke="var(--color-danger)"
                    strokeOpacity="0.6"
                  />
                  <circle
                    r={moon.r + 3}
                    fill="none"
                    stroke="var(--color-danger)"
                    className="[transform-origin:center] animate-[status-ping_1.6s_cubic-bezier(0,0,0.2,1)_infinite] [transform-box:fill-box]"
                  />
                </>
              ) : null}
              <circle
                r={moon.r}
                fill={MOON_COLORS[moon.state]}
                fillOpacity={moon.state === "live" ? moon.brightness : 0.9}
                stroke={hovered?.id === moon.id ? "var(--color-fg)" : "none"}
                className={
                  moon.state === "live"
                    ? "drop-shadow-[0_0_3px_var(--color-ion)]"
                    : undefined
                }
              />
            </g>
          );
        })}

        {layout.satellites.map((satellite) => (
          <g
            key={satellite.id}
            {...interactive(
              { kind: "database", id: satellite.id },
              `Database ${satellite.name}`,
            )}
          >
            <circle
              cx={satellite.x}
              cy={satellite.y}
              r={14}
              fill="transparent"
            />
            <rect
              x={satellite.x - satellite.size / 2}
              y={satellite.y - satellite.size / 2}
              width={satellite.size}
              height={satellite.size}
              transform={`rotate(45 ${satellite.x} ${satellite.y})`}
              fill="var(--color-surface-solid)"
              stroke="var(--color-flare)"
              strokeWidth={hovered?.id === satellite.id ? 1.6 : 1}
            />
            <line
              x1={satellite.x - satellite.size * 1.4}
              x2={satellite.x + satellite.size * 1.4}
              y1={satellite.y}
              y2={satellite.y}
              stroke="var(--color-flare)"
              strokeOpacity="0.6"
            />
            <text
              x={satellite.x}
              y={satellite.y + satellite.size + 13}
              textAnchor="middle"
              className="fill-fg-muted font-sans text-[11px]"
            >
              {satellite.name}
            </text>
          </g>
        ))}
      </svg>
      {tooltip ? (
        <OrbitTooltip
          ref={tooltipRef}
          content={tooltip.content}
          x={tooltip.x}
          y={tooltip.y}
          below={tooltip.y < 120}
        />
      ) : null}
    </div>
  );
}
