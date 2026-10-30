import { describe, expect, it } from "vitest";
import {
  createHetznerProvider,
  createHetznerStorageBoxProvider,
} from "~/providers/hetzner/capabilities";
import {
  createHetznerClient,
  createStorageBoxClient,
} from "~/providers/hetzner/client";
import { hasHetznerCode } from "~/providers/hetzner/errors";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import {
  TEST_CERTIFICATE,
  TEST_PRIVATE_KEY,
} from "~/providers/hetzner/fake/test-certificate";

// The zone, load balancer, certificate and Storage Box routes of the fake, through the real providers.
function setup() {
  const clock = createManualClock();
  const fake = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 2000,
  });
  const options = {
    token: "test-token",
    baseUrl: "http://hetzner.test/v1",
    fetch: fake.fetch,
  };
  return {
    clock,
    fake,
    cloud: createHetznerProvider(createHetznerClient(options)),
    boxes: createHetznerStorageBoxProvider(createStorageBoxClient(options)),
  };
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected a rejection.");
}

describe("fake Hetzner zones", () => {
  it("creates a zone with NS and SOA, changes records, imports and exports zonefiles", async () => {
    const { cloud, clock } = setup();
    const created = await cloud.createZone({ name: "example.com", ttl: 600 });
    expect(created.zone).toMatchObject({
      name: "example.com",
      status: "updating",
      delegationStatus: "unknown",
    });
    expect(created.zone.nameservers.assigned).toHaveLength(3);
    await clock.runUntil(cloud.waitForAction(created.action.id, { clock }));
    expect((await cloud.getZone("example.com"))?.status).toBe("ok");
    expect(
      hasHetznerCode(
        await rejection(cloud.createZone({ name: "example.com" })),
        "uniqueness_error",
      ),
    ).toBe(true);

    const www = { zone: created.zone.id, name: "www", type: "A" as const };
    await cloud.addRecords(www, [{ value: "192.0.2.1" }], 300);
    await cloud.setRecords(www, [{ value: "192.0.2.2" }]);
    await cloud.changeRecordSetTtl(www, null);
    const sets = await cloud.listRecordSets(created.zone.id);
    expect(sets.map((set) => `${set.name}/${set.type}`).sort()).toEqual([
      "@/NS",
      "@/SOA",
      "www/A",
    ]);
    expect(sets.find((set) => set.name === "www")).toMatchObject({
      ttl: null,
      records: [{ value: "192.0.2.2" }],
    });

    const exported = await cloud.exportZonefile(created.zone.id);
    expect(exported).toContain("www IN A 192.0.2.2");

    await cloud.importZonefile(
      created.zone.id,
      "mail 300 IN A 192.0.2.9\n@ IN MX 10 mail.example.com.\n",
    );
    const imported = await cloud.listRecordSets(created.zone.id);
    expect(imported.map((set) => `${set.name}/${set.type}`).sort()).toEqual([
      "@/MX",
      "@/NS",
      "@/SOA",
      "mail/A",
    ]);

    await cloud.deleteRecordSet({
      zone: created.zone.id,
      name: "mail",
      type: "A",
    });
    await cloud.deleteZone(created.zone.id);
    expect(await cloud.getZone(created.zone.id)).toBeNull();
  });
});

describe("fake Hetzner load balancers and certificates", () => {
  it("adds server targets and services, reports health, changes type and deletes", async () => {
    const { cloud, clock } = setup();
    const server = await cloud.createServer({
      name: "web",
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
      sshKeys: [],
    });
    await clock.runUntil(cloud.waitForAction(server.action.id, { clock }));

    const created = await cloud.createLoadBalancer({
      name: "edge",
      type: "lb11",
      location: "fsn1",
      algorithm: "round_robin",
    });
    expect(created.loadBalancer).toMatchObject({ type: "lb11", targets: [] });
    expect(created.loadBalancer.ipv4).not.toBeNull();
    const id = created.loadBalancer.id;
    await clock.runUntil(cloud.waitForAction(created.action.id, { clock }));

    const certificate = await cloud.createCertificate({
      type: "uploaded",
      name: "shop",
      certificate: TEST_CERTIFICATE,
      privateKey: TEST_PRIVATE_KEY,
    });
    expect(certificate.action).toBeNull();
    expect(certificate.certificate.domainNames).toEqual([
      "shop.example.com",
      "www.shop.example.com",
    ]);

    let action = await cloud.addLoadBalancerServerTarget(id, {
      serverId: server.server.id,
      usePrivateIp: false,
    });
    await clock.runUntil(cloud.waitForAction(action.id, { clock }));
    action = await cloud.addLoadBalancerService(id, {
      protocol: "https",
      listenPort: 443,
      destinationPort: 80,
      proxyprotocol: false,
      healthCheck: {
        protocol: "http",
        port: 80,
        intervalSeconds: 15,
        timeoutSeconds: 10,
        retries: 3,
        http: {
          domain: null,
          path: "/health",
          response: null,
          statusCodes: ["2??"],
          tls: false,
        },
      },
      http: {
        stickySessions: true,
        cookieName: "LB",
        cookieLifetimeSeconds: 300,
        certificateIds: [certificate.certificate.id],
        redirectHttp: true,
      },
    });
    await clock.runUntil(cloud.waitForAction(action.id, { clock }));

    const loaded = await cloud.getLoadBalancer(id);
    expect(loaded?.services[0]).toMatchObject({
      protocol: "https",
      http: {
        stickySessions: true,
        certificateIds: [certificate.certificate.id],
        redirectHttp: true,
      },
      healthCheck: { http: { path: "/health" } },
    });
    expect(loaded?.targets).toEqual([
      {
        type: "server",
        serverId: server.server.id,
        usePrivateIp: false,
        health: [{ listenPort: 443, status: "healthy" }],
      },
    ]);
    expect(
      (await cloud.getCertificate(certificate.certificate.id))?.usedBy,
    ).toEqual([{ type: "load_balancer", id }]);
    expect(
      hasHetznerCode(
        await rejection(cloud.deleteCertificate(certificate.certificate.id)),
        "conflict",
      ),
    ).toBe(true);

    action = await cloud.changeLoadBalancerType(id, "lb21");
    await clock.runUntil(cloud.waitForAction(action.id, { clock }));
    expect((await cloud.getLoadBalancer(id))?.type).toBe("lb21");

    action = await cloud.deleteLoadBalancerService(id, 443);
    await clock.runUntil(cloud.waitForAction(action.id, { clock }));
    action = await cloud.removeLoadBalancerServerTarget(id, server.server.id);
    await clock.runUntil(cloud.waitForAction(action.id, { clock }));
    await cloud.deleteCertificate(certificate.certificate.id);
    await cloud.deleteLoadBalancer(id);
    expect(await cloud.getLoadBalancer(id)).toBeNull();
  });

  it("issues a managed certificate when its action ends", async () => {
    const { cloud, clock } = setup();
    const created = await cloud.createCertificate({
      type: "managed",
      name: "managed",
      domainNames: ["example.com"],
    });
    expect(created.certificate.issuance).toBe("pending");
    if (!created.action) throw new Error("No issuance action.");
    await clock.runUntil(cloud.waitForAction(created.action.id, { clock }));
    expect(await cloud.getCertificate(created.certificate.id)).toMatchObject({
      issuance: "completed",
      domainNames: ["example.com"],
    });
  });
});

describe("fake Storage Box API", () => {
  it("lists priced types and runs a box through its life", async () => {
    const { boxes, clock } = setup();
    const types = await boxes.listStorageBoxTypes();
    expect(types.map((type) => type.name)).toEqual([
      "bx11",
      "bx21",
      "bx31",
      "bx41",
    ]);
    expect(types[0]?.prices.map((price) => price.location)).toEqual([
      "fsn1",
      "hel1",
    ]);
    expect(types[0]?.prices[0]?.monthly.netCents).toBeGreaterThan(0);

    expect(
      hasHetznerCode(
        await rejection(
          boxes.createStorageBox({
            name: "weak",
            type: "bx11",
            location: "fsn1",
            password: "short",
            access: {
              ssh: true,
              samba: false,
              webdav: false,
              zfs: false,
              reachableExternally: false,
            },
          }),
        ),
        "invalid_input",
      ),
    ).toBe(true);

    const created = await boxes.createStorageBox({
      name: "backups",
      type: "bx11",
      location: "fsn1",
      password: "Str0ng-Password-For-Tests",
      access: {
        ssh: true,
        samba: false,
        webdav: false,
        zfs: false,
        reachableExternally: false,
      },
    });
    const id = created.storageBox.id;
    expect(created.storageBox).toMatchObject({
      status: "initializing",
      username: `u${id}`,
    });
    await clock.runUntil(
      boxes.waitForStorageBoxAction(created.action.id, { clock }),
    );
    expect((await boxes.getStorageBox(id))?.status).toBe("active");

    const wait = (action: { id: number }) =>
      clock.runUntil(boxes.waitForStorageBoxAction(action.id, { clock }));
    await wait(await boxes.updateStorageBoxAccess(id, { samba: true }));
    expect((await boxes.getStorageBox(id))?.access).toMatchObject({
      ssh: true,
      samba: true,
    });

    const sub = await boxes.createSubaccount(id, {
      homeDirectory: "backups/web",
      password: "Str0ng-Password-For-Tests",
      access: {
        ssh: true,
        samba: false,
        webdav: false,
        reachableExternally: false,
        readonly: true,
      },
    });
    await wait(sub.action);
    expect(await boxes.listSubaccounts(id)).toMatchObject([
      {
        id: sub.subaccountId,
        homeDirectory: "backups/web",
        access: { readonly: true },
      },
    ]);

    const snapshot = await boxes.createSnapshot(id, {
      description: "before upgrade",
    });
    await wait(snapshot.action);
    expect(await boxes.listSnapshots(id)).toMatchObject([
      {
        id: snapshot.snapshotId,
        description: "before upgrade",
        automatic: false,
      },
    ]);

    await wait(
      await boxes.enableSnapshotPlan(id, {
        maxSnapshots: 7,
        hour: 3,
        minute: 0,
        dayOfWeek: null,
        dayOfMonth: null,
      }),
    );
    expect((await boxes.getStorageBox(id))?.snapshotPlan).toMatchObject({
      maxSnapshots: 7,
    });
    await wait(await boxes.disableSnapshotPlan(id));
    await wait(
      await boxes.resetStorageBoxPassword(id, "An0ther-Strong-Password"),
    );
    await wait(await boxes.changeStorageBoxType(id, "bx21"));
    expect((await boxes.getStorageBox(id))?.type.name).toBe("bx21");
    await wait(await boxes.deleteSnapshot(id, snapshot.snapshotId));
    await wait(await boxes.deleteSubaccount(id, sub.subaccountId));
    await wait(await boxes.deleteStorageBox(id));
    expect(await boxes.getStorageBox(id)).toBeNull();
  });
});
