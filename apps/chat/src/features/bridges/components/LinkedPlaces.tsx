import { useSuspenseQuery } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { SERVICE_NAMES } from "~/features/bridges/bridge-services";
import { useTRPC } from "~/platform/trpc-client";

export function LinkedPlaces({ channelId }: { channelId: string }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.bridges.places.queryOptions({ channelId }),
  );
  if (!data.length) return null;
  const places = data.map(
    (place) => `${place.name} on ${SERVICE_NAMES[place.service]}`,
  );
  return (
    <p
      title={`People in ${places.join(" and ")} read and write here too.`}
      className="text-fg-subtle text-caption flex shrink-0 items-center gap-1.5"
    >
      <Link2 className="size-4" />
      <span className="hidden sm:inline">
        {data.map((place) => SERVICE_NAMES[place.service]).join(", ")}
      </span>
    </p>
  );
}
