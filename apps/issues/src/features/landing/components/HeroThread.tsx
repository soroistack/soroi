import type { HeroRoute, Slot } from "~/features/landing/use-hero-route";

const middle = (slot: Slot) => slot.top + slot.height / 2;

// The way of the new issue: through the gap it left in a column, and over to the next one.
export function HeroThread({
  route,
  stop,
}: {
  route: HeroRoute;
  stop: number | null;
}) {
  return (
    <svg aria-hidden className="issues-thread">
      {route.slots.slice(1).map((to, i) => {
        const from = route.slots[i];
        if (!from) return null;
        const y1 = middle(from);
        const y2 = middle(to);
        const half = (from.right + to.left) / 2;
        return (
          <g
            key={to.left}
            data-drawn={(stop !== null && i < stop) || undefined}
          >
            <path
              pathLength={1}
              d={`M${i === 0 ? route.startX : from.left} ${y1}H${from.right}C${half} ${y1} ${half} ${y2} ${to.left} ${y2}`}
            />
            <circle cx={to.left} cy={y2} r="5" />
          </g>
        );
      })}
    </svg>
  );
}
