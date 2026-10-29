import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function LocationList() {
  const trpc = useTRPC();
  const { data: locations } = useSuspenseQuery(
    trpc.locations.list.queryOptions(),
  );

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {locations.map((location) => (
        <li
          key={location.code}
          className="rounded-lg border border-white/10 px-4 py-3"
        >
          <span className="font-mono text-sm text-cyan-300">
            {location.code}
          </span>
          <p className="m-0 text-base">
            {location.city}, {location.country}
          </p>
        </li>
      ))}
    </ul>
  );
}
