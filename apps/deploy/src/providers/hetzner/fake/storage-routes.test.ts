import { describe, expect, it } from "vitest";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { hasHetznerCode } from "~/providers/hetzner/errors";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

function setup() {
  const clock = createManualClock();
  const fake = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 2000,
  });
  const provider = createHetznerProvider(
    createHetznerClient({
      token: "test-token",
      baseUrl: "http://hetzner.test/v1",
      fetch: fake.fetch,
    }),
  );
  return { clock, fake, provider };
}

async function launch(
  { provider, clock }: ReturnType<typeof setup>,
  name: string,
  location = "fsn1",
) {
  const created = await provider.createServer({
    name,
    serverType: "cx23",
    image: "ubuntu-24.04",
    location,
    sshKeys: [],
  });
  await clock.runUntil(provider.waitForAction(created.action.id, { clock }));
  return created.server;
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected a rejection.");
}

describe("fake Hetzner storage routes", () => {
  it("creates a volume attached to a server, then detaches, grows and deletes it", async () => {
    const hetzner = setup();
    const { clock, provider, fake } = hetzner;
    const server = await launch(hetzner, "web");
    const created = await provider.createVolume({
      name: "data",
      sizeGb: 20,
      location: "fsn1",
      format: "ext4",
      serverId: server.id,
      automount: true,
    });
    expect(created.volume).toMatchObject({
      name: "data",
      sizeGb: 20,
      location: "fsn1",
      status: "creating",
      format: "ext4",
      assignee: null,
      linuxDevice: `/dev/disk/by-id/scsi-0HC_Volume_${created.volume.id}`,
    });
    expect(created.nextActions.map((action) => action.command)).toEqual([
      "attach_volume",
    ]);
    const done = await clock.runUntil(
      provider.waitForAction(created.nextActions[0]?.id ?? 0, { clock }),
    );
    expect(done.status).toBe("success");
    expect(await provider.getVolume(created.volume.id)).toMatchObject({
      status: "available",
      assignee: { type: "server", id: server.id },
    });
    expect((await provider.getServer(server.id))?.volumeIds).toEqual([
      created.volume.id,
    ]);

    const refused = await rejection(provider.deleteVolume(created.volume.id));
    expect(hasHetznerCode(refused, "conflict")).toBe(true);

    const detach = await provider.detachVolume(created.volume.id);
    await clock.runUntil(provider.waitForAction(detach.id, { clock }));
    expect((await provider.getServer(server.id))?.volumeIds).toEqual([]);

    const shrink = await rejection(
      provider.resizeVolume(created.volume.id, 20),
    );
    expect(hasHetznerCode(shrink, "invalid_input")).toBe(true);
    const grow = await provider.resizeVolume(created.volume.id, 30);
    await clock.runUntil(provider.waitForAction(grow.id, { clock }));
    expect((await provider.getVolume(created.volume.id))?.sizeGb).toBe(30);

    const renamed = await provider.updateVolume(created.volume.id, {
      name: "archive",
    });
    expect(renamed.name).toBe("archive");

    await provider.deleteVolume(created.volume.id);
    expect(fake.state.volumes).toEqual([]);
  });

  it("refuses to attach a volume to a server in another location", async () => {
    const hetzner = setup();
    const { clock, provider } = hetzner;
    const server = await launch(hetzner, "far", "hel1");
    const created = await provider.createVolume({
      name: "data",
      sizeGb: 10,
      location: "fsn1",
    });
    await clock.runUntil(provider.waitForAction(created.action.id, { clock }));
    const refused = await rejection(
      provider.attachVolume(created.volume.id, { serverId: server.id }),
    );
    expect(hasHetznerCode(refused, "invalid_input")).toBe(true);
  });

  it("takes a snapshot, reports its size when done, converts a backup and deletes images", async () => {
    const hetzner = setup();
    const { clock, provider, fake } = hetzner;
    const server = await launch(hetzner, "db");
    const snapshot = await provider.createServerSnapshot(server.id, {
      description: "before upgrade",
      labels: { team: "ops" },
    });
    expect(snapshot.image).toMatchObject({
      type: "snapshot",
      status: "creating",
      description: "before upgrade",
      imageSizeGb: null,
      diskSizeGb: server.primaryDiskGb,
      labels: { team: "ops" },
    });
    await clock.runUntil(provider.waitForAction(snapshot.action.id, { clock }));
    const finished = await provider.getImage(snapshot.image.id);
    expect(finished?.status).toBe("available");
    expect(finished?.imageSizeGb).toBeGreaterThan(0);

    const listed = await provider.listImages({ types: ["snapshot"] });
    expect(listed.map((image) => image.id)).toEqual([snapshot.image.id]);

    const rebuild = await provider.rebuildServer(server.id, {
      image: String(snapshot.image.id),
    });
    await clock.runUntil(provider.waitForAction(rebuild.action.id, { clock }));
    expect((await provider.getServer(server.id))?.image?.id).toBe(
      snapshot.image.id,
    );

    fake.state.images.push({
      ...structuredClone(fake.state.images[0] ?? never()),
      id: 9001,
      type: "backup",
      bound_to: server.id,
      description: "Backup 1",
      labels: {},
    });
    const converted = await provider.updateImage(9001, {
      type: "snapshot",
      labels: { owner: "me" },
    });
    expect(converted).toMatchObject({
      type: "snapshot",
      boundToServerId: null,
      labels: { owner: "me" },
    });

    await provider.deleteImage(snapshot.image.id);
    await provider.deleteImage(9001);
    expect(fake.state.images).toEqual([]);
  });

  it("creates spread placement groups and refuses to delete one with servers", async () => {
    const { provider, fake } = setup();
    const group = await provider.createPlacementGroup({
      name: "replicas",
      labels: { a: "b" },
    });
    expect(group).toMatchObject({
      name: "replicas",
      type: "spread",
      serverIds: [],
    });
    const stored = fake.state.placementGroups[0];
    if (!stored) throw new Error("No group in the fake.");
    stored.servers = [123];
    const refused = await rejection(provider.deletePlacementGroup(group.id));
    expect(hasHetznerCode(refused, "conflict")).toBe(true);
    stored.servers = [];
    await provider.deletePlacementGroup(group.id);
    expect(await provider.getPlacementGroup(group.id)).toBe(null);
  });
});

function never(): never {
  throw new Error("Missing fixture.");
}
