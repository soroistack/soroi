import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import type { CloudImage } from "~/providers/hetzner/resources/images";
import type { ServerType } from "~/providers/hetzner/resources/server-types";
import { TRPCError } from "@trpc/server";
import {
  CAPACITY_MESSAGE,
  defaultCloudDeps,
} from "~/features/cloud-resources/server/service";

const CATALOG_TTL_MS = 60 * 60 * 1000;

export interface ServerCatalogData {
  serverTypes: ServerType[];
  // System images that Hetzner still offers, for both architectures.
  images: CloudImage[];
}

// Every project sees the same server types and system images. Orbit caches them for an hour.
export function createServerCatalog(
  deps: CloudDeps & { now?: () => number } = defaultCloudDeps,
) {
  const now = deps.now ?? Date.now;
  let cached: { data: ServerCatalogData; loadedAt: number } | null = null;
  let inFlight: Promise<ServerCatalogData> | null = null;

  // A workspace without a project reads the catalog from any pool project, so it is not placed early.
  async function projectFor(
    db: DbOrTx,
    workspace: { hetznerProjectId: string | null },
  ) {
    if (workspace.hetznerProjectId) return workspace.hetznerProjectId;
    const { listProjects } =
      await import("~/features/project-pool/server/service");
    const projects = await listProjects(db);
    const project =
      projects.find((entry) => entry.purpose === "workspaces") ?? projects[0];
    if (!project) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: CAPACITY_MESSAGE,
      });
    }
    return project.id;
  }

  async function load(
    db: DbOrTx,
    workspace: { hetznerProjectId: string | null },
  ): Promise<ServerCatalogData> {
    const projectId = await projectFor(db, workspace);
    const { cloud } = await deps.providers(db, projectId, "background");
    const [serverTypes, images] = await Promise.all([
      cloud.listServerTypes(),
      cloud.listImages({ types: ["system"] }),
    ]);
    return {
      serverTypes,
      images: images.filter(
        (image) => image.status === "available" && image.deprecation === null,
      ),
    };
  }

  return {
    get: async (
      db: DbOrTx,
      workspace: { hetznerProjectId: string | null },
    ): Promise<ServerCatalogData> => {
      if (cached && now() - cached.loadedAt < CATALOG_TTL_MS) {
        return cached.data;
      }
      inFlight ??= load(db, workspace)
        .then((data) => {
          cached = { data, loadedAt: now() };
          return data;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
  };
}

export type ServerCatalog = ReturnType<typeof createServerCatalog>;

export const defaultServerCatalog = createServerCatalog();

export function findServerType(catalog: ServerCatalogData, name: string) {
  return catalog.serverTypes.find((type) => type.name === name) ?? null;
}

// Matches the image name (ubuntu-24.04) or its numeric ID for the server's architecture.
export function findSystemImage(
  catalog: ServerCatalogData,
  nameOrId: string,
  architecture: CloudImage["architecture"],
) {
  return (
    catalog.images.find(
      (image) =>
        image.architecture === architecture &&
        (image.name === nameOrId || String(image.id) === nameOrId),
    ) ?? null
  );
}
