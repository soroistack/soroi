import type { PaletteContext } from "~/features/palette/palette";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMatches, useParams, useRouteContext } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { useWorkspaces } from "~/features/workspaces/use-workspaces";
import { useTRPC } from "~/platform/trpc-client";

function leafField<T>(data: unknown, key: string, fallback: T): T {
  if (data && typeof data === "object" && key in data)
    return (data as Record<string, T>)[key] ?? fallback;
  return fallback;
}

// Reads the page from the router: the repo of a repo page, and the file, folder and ref it shows.
export function usePaletteContext(): PaletteContext {
  const trpc = useTRPC();
  const viewer = useViewer();
  const workspaces = useWorkspaces();
  const pinnedApps = useRouteContext({
    from: "__root__",
    select: (c) => c.pinnedApps,
  });
  const ns = useParams({ strict: false, select: (p) => p.ns ?? "" });
  const name = useParams({ strict: false, select: (p) => p.name ?? "" });
  // client-query: the repo layout's loader already loaded the header, so this reads the cache.
  const header = useQuery({
    ...trpc.browse.repo.queryOptions({ ns, name }),
    enabled: ns !== "" && name !== "",
    retry: false,
  }).data;
  const routeId = useMatches({ select: (m) => m.at(-1)?.routeId ?? "" });
  const ref = useMatches({
    select: (m) => leafField(m.at(-1)?.loaderData, "ref", ""),
  });
  const path = useMatches({
    select: (m) => leafField(m.at(-1)?.loaderData, "path", ""),
  });
  const lines = useMatches({
    select: (m) => leafField(m.at(-1)?.loaderData, "lines", 0),
  });
  return useMemo(() => {
    const kind =
      routeId === "/$ns/$name/blob/$"
        ? ("blob" as const)
        : routeId === "/$ns/$name/tree/$" || routeId === "/$ns/$name/"
          ? ("tree" as const)
          : ("other" as const);
    return {
      viewer,
      workspaces,
      pinnedApps,
      repo:
        header && ns ? { ...header, ref: ref || header.defaultBranch } : null,
      view: { kind, path: kind === "other" ? "" : path, lines },
    };
  }, [viewer, workspaces, pinnedApps, header, ns, routeId, ref, path, lines]);
}
