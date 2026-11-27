// Dokkr was called Orbit. Resources made before the rename carry orbit.* labels, and each project
// has an egress firewall with the old name. The mirror sync relabels them as it lists them. This
// is the only cloud-resources code that may name the old names.
import type { CloudResourceKind } from "~/features/cloud-resources/cloud-resources";
import type { FetchedResource } from "~/features/cloud-resources/server/mirror-diff";
import type { ProjectProviders } from "~/features/cloud-resources/server/resource-fields";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNull } from "drizzle-orm";
import { describeResource } from "~/features/cloud-resources/server/resource-fields";
import { CloudResource } from "~/features/cloud-resources/server/schema";

const OLD_LABEL_PREFIX = "orbit.";
export const OLD_SYSTEM_FIREWALL_NAME = "orbit-system-egress";

interface Changes {
  name?: string;
  labels: Record<string, string>;
}

// Only kinds whose labels Dokkr can change. The rest keep their old labels, which Dokkr reads
// only to adopt a resource after a lost write.
const UPDATERS: Partial<
  Record<
    CloudResourceKind,
    (
      providers: ProjectProviders,
      id: number,
      changes: Changes,
    ) => Promise<unknown>
  >
> = {
  server: ({ cloud }, id, changes) => cloud.updateServer(id, changes),
  volume: ({ cloud }, id, changes) => cloud.updateVolume(id, changes),
  network: ({ cloud }, id, changes) => cloud.updateNetwork(id, changes),
  firewall: ({ cloud }, id, changes) => cloud.updateFirewall(id, changes),
  primary_ip: ({ cloud }, id, changes) => cloud.updatePrimaryIp(id, changes),
  floating_ip: ({ cloud }, id, changes) => cloud.updateFloatingIp(id, changes),
  image: ({ cloud }, id, changes) =>
    cloud.updateImage(id, { labels: changes.labels }),
};

// The labels with orbit.* keys renamed to dokkr.*, or null when nothing changes.
export function renamedLabels(labels: Record<string, string>) {
  const keys = Object.keys(labels);
  if (!keys.some((key) => key.startsWith(OLD_LABEL_PREFIX))) return null;
  return Object.fromEntries(
    Object.entries(labels).map(([key, value]) => [
      key.startsWith(OLD_LABEL_PREFIX)
        ? `dokkr.${key.slice(OLD_LABEL_PREFIX.length)}`
        : key,
      value,
    ]),
  );
}

// Relabels listed resources in place, so the sync stores what Hetzner now has. A resource that
// fails keeps its old labels and is tried again at the next sync.
export async function renameOldLabels(
  kind: CloudResourceKind,
  fetched: FetchedResource[],
  providers: ProjectProviders,
  newFirewallName: string,
) {
  const update = UPDATERS[kind];
  if (!update) return;
  for (const [index, resource] of fetched.entries()) {
    const labels = renamedLabels(resource.fields.labels);
    const rename =
      kind === "firewall" &&
      resource.fields.hetznerName === OLD_SYSTEM_FIREWALL_NAME;
    if (!labels && !rename) continue;
    try {
      const data = await update(providers, Number(resource.fields.hetznerId), {
        labels: labels ?? resource.fields.labels,
        ...(rename ? { name: newFirewallName } : {}),
      });
      fetched[index] = {
        data,
        fields: describeResource(kind, data as never),
      };
    } catch (error) {
      console.error(
        `Could not rename the labels of ${kind} ${resource.fields.hetznerId}`,
        error,
      );
    }
  }
}

// A server created before the first sync after the deploy would otherwise get a second egress
// firewall, because Dokkr looks the firewall up by its new name.
export async function renameOldSystemFirewall(
  db: DbOrTx,
  projectId: string,
  providers: () => Promise<ProjectProviders>,
  newName: string,
  newLabels: Record<string, string>,
) {
  const [old] = await db
    .select({ id: CloudResource.id, hetznerId: CloudResource.hetznerId })
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.hetznerProjectId, projectId),
        eq(CloudResource.kind, "firewall"),
        isNull(CloudResource.workspaceId),
        eq(CloudResource.hetznerName, OLD_SYSTEM_FIREWALL_NAME),
        isNull(CloudResource.goneAt),
      ),
    );
  if (!old) return;
  const { cloud } = await providers();
  const firewall = await cloud.updateFirewall(Number(old.hetznerId), {
    name: newName,
    labels: newLabels,
  });
  await db
    .update(CloudResource)
    .set({ name: newName, hetznerName: newName, data: firewall })
    .where(eq(CloudResource.id, old.id));
}
