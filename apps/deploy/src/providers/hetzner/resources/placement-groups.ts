import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawPlacementGroup =
  CloudResponse<"/placement_groups">["placement_groups"][number];

export interface PlacementGroup {
  id: number;
  name: string;
  type: RawPlacementGroup["type"];
  serverIds: number[];
  labels: Record<string, string>;
  createdAt: string;
}

export function toPlacementGroup(raw: RawPlacementGroup): PlacementGroup {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type,
    serverIds: raw.servers,
    labels: raw.labels,
    createdAt: raw.created,
  };
}

export function listPlacementGroups(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/placement_groups", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.placement_groups.map(toPlacementGroup),
  );
}

export function getPlacementGroup(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/placement_groups/{id}", { path: { id } });
    return toPlacementGroup(body.placement_group);
  });
}
