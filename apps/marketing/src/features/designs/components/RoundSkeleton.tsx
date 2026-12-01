import type { Format } from "~/features/export/formats";
import { gridFor } from "~/features/designs/preview-grid";

export function RoundSkeleton({
  count,
  format,
}: {
  count: number;
  format: Format;
}) {
  return (
    <ul className={gridFor(format)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex flex-col gap-2">
          <div
            className="rounded-control bg-raised animate-pulse"
            style={{
              aspectRatio: `${format.width} / ${format.height}`,
              animationDelay: `${i * 120}ms`,
            }}
          />
          <div className="bg-raised h-4 w-1/2 animate-pulse rounded" />
        </li>
      ))}
    </ul>
  );
}
