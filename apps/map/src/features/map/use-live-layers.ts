import type { MapLayers } from "@soroi/map-nav";
import type { Bus } from "~/features/traffic/bus";
import type { FlowSegment } from "~/features/traffic/road-event";
import { useQuery } from "@tanstack/react-query";

type Live = { flow: Pick<FlowSegment, "line" | "level">[]; buses: Bus[] };

const NOTHING: Live = { flow: [], buses: [] };

export function useLiveLayers(layers: MapLayers): Live {
  const { data = NOTHING } = useQuery({
    queryKey: ["live"],
    queryFn: async () => {
      const response = await fetch("/api/live");
      if (!response.ok) throw new Error(`Live layers: ${response.status}`);
      return (await response.json()) as Live;
    },
    enabled: layers.traffic || layers.buses,
    refetchInterval: 10_000,
  });
  return {
    flow: layers.traffic ? data.flow : NOTHING.flow,
    buses: layers.buses ? data.buses : NOTHING.buses,
  };
}
