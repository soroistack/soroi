import { useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useTRPC } from "~/platform/trpc-client";
import { listContainer, listItem } from "~/ui/motion-presets";

function formatCoordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(2)}°${value >= 0 ? positive : negative}`;
}

export function LocationList() {
  const trpc = useTRPC();
  const { data: locations } = useSuspenseQuery(
    trpc.locations.list.queryOptions(),
  );

  return (
    <motion.ul
      variants={listContainer}
      initial="hidden"
      animate="visible"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      {locations.map((location) => (
        <motion.li
          key={location.code}
          variants={listItem}
          className="glass group rounded-panel hover:border-ion/35 relative flex items-center gap-4 px-4 py-3.5 transition-[border-color] duration-200"
        >
          <span className="rounded-control border-line bg-raised/50 text-ion grid h-10 w-14 shrink-0 place-items-center border font-mono text-sm">
            {location.code}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-fg truncate text-[0.9375rem]">
              {location.city}
              <span className="text-fg-subtle">, {location.country}</span>
            </span>
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {formatCoordinate(location.lat, "N", "S")}{" "}
              {formatCoordinate(location.lng, "E", "W")} ·{" "}
              {location.networkZone}
            </span>
          </div>
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-fg font-mono text-lg leading-none tabular-nums">
              {location.serverCount}
            </span>
            <span className="text-fg-subtle text-[0.6875rem]">
              {location.serverCount === 1 ? "server" : "servers"}
            </span>
          </span>
        </motion.li>
      ))}
    </motion.ul>
  );
}
