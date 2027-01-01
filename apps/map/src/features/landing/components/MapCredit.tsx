import { cn } from "@soroi/ui";

const link = "hover:text-fg transition-colors duration-150";

export function MapCredit({ className }: { className?: string }) {
  return (
    <p
      className={cn("text-fg-subtle flex flex-wrap gap-x-2 text-xs", className)}
    >
      <a href="https://openfreemap.org" className={link}>
        OpenFreeMap
      </a>
      <a href="https://www.openmaptiles.org/" className={link}>
        © OpenMapTiles
      </a>
      <a href="https://www.openstreetmap.org/copyright" className={link}>
        © OpenStreetMap contributors
      </a>
    </p>
  );
}
