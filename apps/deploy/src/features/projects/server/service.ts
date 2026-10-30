import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { ServerDeps } from "~/features/servers/server/service";
import type { DbOrTx } from "~/platform/db";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { DATABASE_SIZES } from "~/features/databases/databases";
import { getDatabaseOptions } from "~/features/databases/server/service";
import { LOCATIONS } from "~/features/locations/locations";
import {
  PROJECT_SIZE_NAMES,
  pickServerType,
  pickUbuntuLts,
  STORAGE_SIZES_GB,
} from "~/features/projects/projects";
import { getCreateOptions } from "~/features/servers/server/service";
import { listStorageBoxTypes } from "~/features/storage-boxes/server/service";

const billing = () => import("~/features/billing/server/service");

async function orNull<T>(load: () => Promise<T>) {
  try {
    return await load();
  } catch {
    return null;
  }
}

// The defaults and prices the quick-launch cards and the project screen show before anything
// is planned. Every price comes from billing's quote functions. Excludes VAT.
export async function getLaunchOptions(
  db: DbOrTx,
  workspace: WorkspaceRow,
  deps: ServerDeps = defaultCloudDeps,
) {
  const { quoteServer, quoteVolume } = await billing();
  const [options, databaseOptions, boxTypes] = await Promise.all([
    getCreateOptions(db, workspace, deps),
    orNull(() => getDatabaseOptions()),
    orNull(() => listStorageBoxTypes()),
  ]);
  const databaseLocations = new Set(databaseOptions?.locations ?? []);
  const dbPreset = DATABASE_SIZES.small;

  const locations = await Promise.all(
    LOCATIONS.map(async (location) => {
      const sizes = await Promise.all(
        PROJECT_SIZE_NAMES.map(async (size) => {
          const type = pickServerType(options.serverTypes, location.code, size);
          if (!type) return { size, server: null };
          const quote = await quoteServer(
            {
              serverType: type.name,
              location: location.code,
              primaryIpv4: true,
              primaryIpv6: true,
              backups: true,
            },
            deps.pricing,
          );
          return {
            size,
            server: {
              type: type.name,
              cores: type.cores,
              memoryGb: type.memoryGb,
              diskGb: type.diskGb,
              monthlyCents: quote.monthlyCents,
            },
          };
        }),
      );
      // The same lines database.create quotes: its server with both IPs, and its data volume.
      const database = databaseLocations.has(location.code)
        ? await orNull(async () => {
            const [server, volume] = await Promise.all([
              quoteServer(
                {
                  serverType: dbPreset.serverType,
                  location: location.code,
                  primaryIpv4: true,
                  primaryIpv6: true,
                  backups: false,
                },
                deps.pricing,
              ),
              quoteVolume(
                { sizeGb: dbPreset.volumeGb, location: location.code },
                deps.pricing,
              ),
            ]);
            return {
              volumeGb: dbPreset.volumeGb,
              monthlyCents: server.monthlyCents + volume.monthlyCents,
            };
          })
        : null;
      const storage = await Promise.all(
        STORAGE_SIZES_GB.map(async (sizeGb) => ({
          sizeGb,
          monthlyCents: (
            await quoteVolume({ sizeGb, location: location.code }, deps.pricing)
          ).monthlyCents,
        })),
      );
      return {
        code: location.code,
        city: location.city,
        country: location.country,
        sizes,
        database,
        storage,
      };
    }),
  );

  // The smallest Storage Box on sale, with its cheapest location.
  const storageBox =
    (boxTypes ?? [])
      .filter((type) => !type.deprecated && type.prices.length > 0)
      .sort((a, b) => a.sizeBytes - b.sizeBytes)
      .map((type) => {
        const [cheapest] = [...type.prices].sort(
          (a, b) => a.monthlyCents - b.monthlyCents,
        );
        return cheapest
          ? {
              type: type.name,
              sizeBytes: type.sizeBytes,
              location: cheapest.location,
              locations: type.prices.map((price) => price.location),
              monthlyCents: cheapest.monthlyCents,
            }
          : null;
      })
      .find((entry) => entry !== null) ?? null;

  return {
    image: pickUbuntuLts(options.images),
    sshKeys: options.sshKeys.map((key) => ({ id: key.id, name: key.name })),
    locations,
    storageBox,
    quota: options.quota,
  };
}

export type LaunchOptions = Awaited<ReturnType<typeof getLaunchOptions>>;
