import type { Ref } from "react";
import type {
  DomainDots,
  DomainTone,
} from "~/features/home/components/orbit-map-outposts";
import { domainDotsRotation } from "~/features/home/components/orbit-map-outposts";

const DOT_COLORS: Record<DomainTone, string> = {
  active: "var(--color-ion)",
  pending: "var(--color-flare)",
  error: "var(--color-danger)",
};

interface OrbitDomainDotsProps {
  group: DomainDots;
  highlighted: boolean;
  // The map turns this group on each animation frame.
  spinRef: Ref<SVGGElement>;
}

// A body's domains: tiny dots on a small orbit, colored by DNS state. Names show only in the tooltip.
export function OrbitDomainDots({
  group,
  highlighted,
  spinRef,
}: OrbitDomainDotsProps) {
  return (
    <g transform={`translate(${group.cx} ${group.cy})`}>
      <circle
        r={group.orbit}
        fill="none"
        stroke="transparent"
        strokeWidth={group.host === "moon" ? 6 : 8}
        pointerEvents="stroke"
      />
      <circle
        r={group.orbit}
        fill="none"
        stroke="var(--color-line-strong)"
        strokeOpacity={highlighted ? 1 : 0}
        className="transition-[stroke-opacity] duration-150"
      />
      <g ref={spinRef} transform={`rotate(${domainDotsRotation(group, 0)})`}>
        {group.dots.map((dot) => (
          <circle
            key={dot.id}
            cx={group.orbit * Math.cos(dot.offset)}
            cy={group.orbit * Math.sin(dot.offset)}
            r={highlighted ? group.dotR * 1.4 : group.dotR}
            fill={DOT_COLORS[dot.tone]}
          />
        ))}
      </g>
    </g>
  );
}
