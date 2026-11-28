import { apps } from "~/features/catalog/apps";

const cells = apps.slice(0, 9);

// A 3x3 grid of the apps: ready ones in their own color, coming ones in gray.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 19 19" aria-hidden="true" className={className}>
      {cells.map((app, i) => (
        <rect
          key={app.id}
          x={(i % 3) * 7}
          y={Math.floor(i / 3) * 7}
          width="5"
          height="5"
          rx="1.5"
          fill={app.status === "ready" ? app.accent : "var(--line-strong)"}
        />
      ))}
    </svg>
  );
}
