import type { GlobeLocation } from "~/features/globe/globe";
import {
  FLAT_MAP,
  flatLandDotsPath,
  LABEL_SIDE,
  MAX_VISIBLE_SATELLITES,
  projectFlat,
} from "~/features/globe/globe";

const LAND_PATH = flatLandDotsPath(2.4);

// Static flat map for the server, mobile, reduced motion and devices without WebGL.
export function GlobeFallback({
  locations,
}: {
  locations: readonly GlobeLocation[];
}) {
  return (
    <svg
      role="img"
      aria-label={`Map of ${locations.length} locations`}
      viewBox={`0 0 ${FLAT_MAP.width} ${FLAT_MAP.height}`}
      className="h-auto w-full overflow-visible"
    >
      <path
        d={LAND_PATH}
        stroke="var(--color-fg-subtle)"
        strokeOpacity={0.45}
        strokeWidth={1.1}
        strokeLinecap="round"
      />
      {locations.map((location) => {
        const { x, y } = projectFlat(location.lat, location.lng);
        const satellites = Math.min(
          location.satellites,
          MAX_VISIBLE_SATELLITES,
        );
        const left = LABEL_SIDE[location.code] === "left";

        return (
          <g key={location.code} transform={`translate(${x} ${y})`}>
            <title>
              {`${location.code} · ${location.city} · ${location.satellites} in orbit`}
            </title>
            <ellipse
              rx={9}
              ry={3.6}
              fill="none"
              stroke="var(--color-ion)"
              strokeOpacity={0.35}
              strokeWidth={0.4}
              transform="rotate(-18)"
            />
            {Array.from({ length: satellites }, (_, index) => {
              const angle = (index / satellites) * Math.PI * 2;
              const sx = Math.cos(angle) * 9;
              const sy = Math.sin(angle) * 3.6;
              const rad = (-18 * Math.PI) / 180;
              return (
                <circle
                  key={index}
                  cx={sx * Math.cos(rad) - sy * Math.sin(rad)}
                  cy={sx * Math.sin(rad) + sy * Math.cos(rad)}
                  r={0.9}
                  fill="var(--color-flare)"
                />
              );
            })}
            <circle r={4} fill="var(--color-ion)" fillOpacity={0.15} />
            <circle r={1.6} fill="var(--color-ion)" />
            <text
              x={left ? -6 : 6}
              y={left ? 6 : -3}
              textAnchor={left ? "end" : "start"}
              className="fill-fg font-mono text-[5px]"
            >
              {location.code}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
