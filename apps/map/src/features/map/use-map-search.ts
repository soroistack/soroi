import type { MapSearch } from "~/features/map/map-url";
import { getRouteApi, useNavigate } from "@tanstack/react-router";

const route = getRouteApi("/");

/** The page state from the URL, and a setter that keeps the map position in the hash. */
export function useMapSearch() {
  const search = route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const setSearch = (next: MapSearch, { replace = false } = {}) =>
    navigate({ search: next, hash: (hash) => hash ?? "", replace });
  return { search, setSearch };
}
