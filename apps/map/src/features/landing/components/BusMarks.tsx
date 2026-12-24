import type { LngLat } from "@soroi/map-nav";
import type { MapView } from "~/features/landing/demo-map";
import { useEffect, useRef } from "react";
import { cumulativeDistances, pointAlong } from "@soroi/map-nav";
import { project } from "~/features/landing/demo-map";

const LAP_SECONDS = 16;
const HELD_SPEED = 0.1;

// Buses that drive along a street on the map. A held one crawls.
export function BusMarks({
  view,
  street,
  lines,
  held,
  onToggle,
}: {
  view: MapView;
  street: LngLat[];
  lines: string[];
  held: string[];
  onToggle: (line: string) => void;
}) {
  const root = useRef<SVGGElement>(null);
  const heldNow = useRef(held);
  heldNow.current = held;

  // effect: the buses move outside React, sixty times a second.
  useEffect(() => {
    const group = root.current;
    if (!group) return;
    const marks = [...group.children] as SVGGElement[];
    const along = cumulativeDistances(street);
    const length = along.at(-1) ?? 0;
    const laps = marks.map((_, i) => (i + 0.6) / marks.length);
    const place = () =>
      marks.forEach((mark, i) => {
        const lap = laps[i]!;
        const { point } = pointAlong(street, along, lap * length);
        mark.setAttribute("transform", `translate(${project(view, point)})`);
        mark.style.opacity = String(Math.min(1, lap * 12, (1 - lap) * 12));
      });
    place();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let last = 0;
    const drive = (now: number) => {
      const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      laps.forEach((lap, i) => {
        const speed = heldNow.current.includes(lines[i]!) ? HELD_SPEED : 1;
        laps[i] = (lap + (seconds * speed) / LAP_SECONDS) % 1;
      });
      place();
      frame = requestAnimationFrame(drive);
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry?.isIntersecting) frame = requestAnimationFrame(drive);
    });
    seen.observe(group.ownerSVGElement!);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
    };
  }, [view, street, lines]);

  return (
    <g ref={root}>
      {lines.map((line) => (
        <g
          key={line}
          className="map-bus"
          data-held={held.includes(line) || undefined}
          onClick={() => onToggle(line)}
        >
          <rect x="-16" y="-11" width="32" height="22" rx="6" />
          <text y="4.5">{line}</text>
        </g>
      ))}
    </g>
  );
}
