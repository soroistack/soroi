import { describe, expect, it } from "vitest";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { hasHetznerCode } from "~/providers/hetzner/errors";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import {
  isOrderableIn,
  isQueueableIn,
} from "~/providers/hetzner/resources/server-types";

function setup() {
  const clock = createManualClock();
  const fake = createFakeHetzner({ clock, actionDurationMs: 4000 });
  const client = createHetznerClient({
    token: "test-token",
    fetch: fake.fetch,
  });
  const provider = createHetznerProvider(client);
  // waitForAction sleeps on the same manual clock that drives the fake's actions.
  const settle = <T>(promise: Promise<T>) => clock.runUntil(promise);
  return { clock, fake, provider, settle };
}

describe("servers against the fake API", () => {
  it("creates, powers off and deletes a server", async () => {
    const { clock, provider, settle } = setup();
    await provider.createSshKey({
      name: "ops",
      publicKey: "ssh-ed25519 AAAA ops",
    });

    const created = await provider.createServer({
      name: "web-1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
      sshKeys: ["ops"],
      labels: { "dokkr.workspace": "ws-1" },
    });
    expect(created.server).toMatchObject({
      name: "web-1",
      status: "initializing",
      location: "fsn1",
      serverType: { name: "cx23", cores: 2, memoryGb: 4 },
    });
    expect(created.rootPassword).toBeNull();
    expect(created.server.ipv4).not.toBeNull();

    const createAction = await settle(
      provider.waitForAction(created.action.id, { clock }),
    );
    expect(createAction.status).toBe("success");
    expect((await provider.getServer(created.server.id))?.status).toBe(
      "running",
    );

    const ips = await provider.listPrimaryIps();
    expect(
      ips.filter((ip) => ip.assignee?.id === created.server.id),
    ).toHaveLength(2);

    const powerOff = await provider.runPowerCommand(
      created.server.id,
      "poweroff",
    );
    expect(powerOff.command).toBe("stop_server");
    await expect(
      provider.runPowerCommand(created.server.id, "poweron"),
    ).rejects.toSatisfy((error) => hasHetznerCode(error, "locked"));
    await settle(provider.waitForAction(powerOff.id, { clock }));
    expect((await provider.getServer(created.server.id))?.status).toBe("off");

    const listed = await provider.listServers({
      labelSelector: "dokkr.workspace=ws-1",
    });
    expect(listed.map((server) => server.name)).toEqual(["web-1"]);

    const deletion = await provider.deleteServer(created.server.id);
    if (!deletion) throw new Error("Expected a delete action");
    expect((await provider.getServer(created.server.id))?.status).toBe(
      "deleting",
    );
    await settle(provider.waitForAction(deletion.id, { clock }));
    expect(await provider.getServer(created.server.id)).toBeNull();
    expect(await provider.listPrimaryIps()).toHaveLength(0);
  });

  it("rejects a server type that is not available in the location", async () => {
    const { provider } = setup();
    const types = await provider.listServerTypes();
    const cpx22 = types.find((type) => type.name === "cpx22");
    if (!cpx22) throw new Error("Fake has no cpx22");
    expect(isOrderableIn(cpx22, "fsn1")).toBe(true);
    expect(isOrderableIn(cpx22, "ash")).toBe(false);
    expect(
      types.find((type) => type.name === "cx22")?.deprecation,
    ).not.toBeNull();

    await expect(
      provider.createServer({
        name: "us-1",
        serverType: "cpx22",
        image: "ubuntu-24.04",
        location: "ash",
      }),
    ).rejects.toSatisfy((error) =>
      hasHetznerCode(error, "resource_unavailable"),
    );
  });

  it("tells out-of-stock types apart from types a location does not sell", async () => {
    const { provider } = setup();
    const types = await provider.listServerTypes();
    const find = (name: string) => {
      const type = types.find((entry) => entry.name === name);
      if (!type) throw new Error(`Fake has no ${name}`);
      return type;
    };
    expect(isQueueableIn(find("cx33"), "hel1")).toBe(true);
    expect(isQueueableIn(find("cx33"), "fsn1")).toBe(false);
    expect(isQueueableIn(find("cx33"), "ash")).toBe(false);
    expect(isQueueableIn(find("cpx22"), "ash")).toBe(true);
    expect(isQueueableIn(find("cx22"), "fsn1")).toBe(false);
  });

  it("puts a type back in stock for orders and type changes", async () => {
    const { clock, fake, provider, settle } = setup();
    const order = {
      name: "hel-1",
      serverType: "cx33",
      image: "ubuntu-24.04",
      location: "hel1",
    };
    await expect(provider.createServer(order)).rejects.toSatisfy((error) =>
      hasHetznerCode(error, "resource_unavailable"),
    );

    fake.setServerTypeStock("cx33", "hel1", true);
    const cx33 = (await provider.listServerTypes()).find(
      (type) => type.name === "cx33",
    );
    expect(cx33 && isOrderableIn(cx33, "hel1")).toBe(true);
    const created = await provider.createServer(order);
    await settle(provider.waitForAction(created.action.id, { clock }));

    fake.setServerTypeStock("cx43", "hel1", false);
    const off = await provider.runPowerCommand(created.server.id, "poweroff");
    await settle(provider.waitForAction(off.id, { clock }));
    await expect(
      provider.changeServerType(created.server.id, {
        serverType: "cx43",
        upgradeDisk: false,
      }),
    ).rejects.toSatisfy((error) =>
      hasHetznerCode(error, "resource_unavailable"),
    );
  });

  it("rejects a duplicate name with uniqueness_error", async () => {
    const { provider } = setup();
    const input = {
      name: "db-1",
      serverType: "cax11",
      image: "debian-12",
      location: "hel1",
    };
    const first = await provider.createServer(input);
    expect(first.server.serverType.architecture).toBe("arm");
    await expect(provider.createServer(input)).rejects.toSatisfy((error) =>
      hasHetznerCode(error, "uniqueness_error"),
    );
  });

  it("returns synthetic metrics as numbers with millisecond times", async () => {
    const { provider, clock } = setup();
    const created = await provider.createServer({
      name: "metrics-1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "nbg1",
    });
    const end = new Date(clock.now());
    const start = new Date(clock.now() - 3_600_000);
    const metrics = await provider.getServerMetrics(created.server.id, {
      types: ["cpu", "network"],
      start,
      end,
    });
    const cpu = metrics.series.cpu ?? [];
    expect(cpu.length).toBeGreaterThan(10);
    expect(cpu.length).toBeLessThanOrEqual(500);
    expect(cpu[0]?.time).toBe(start.getTime());
    expect(typeof cpu[0]?.value).toBe("number");
    expect(Object.keys(metrics.series)).toContain("network.0.bandwidth.in");
  });

  it("maps seeded networking, volume, DNS and storage resources", async () => {
    const { provider, fake } = setup();
    const [firewall] = await provider.listFirewalls();
    expect(
      firewall?.rules.find((rule) => rule.direction === "out"),
    ).toMatchObject({
      destinationIps: ["0.0.0.0/0", "::/0"],
      port: "443",
    });
    expect((await provider.listVolumes())[0]).toMatchObject({
      assignee: null,
      sizeGb: 10,
    });
    expect((await provider.listNetworks())[0]?.ipRange).toBe("10.0.0.0/16");

    const zone = await provider.getZone("dokkr.test");
    expect(zone?.recordCount).toBe(2);
    const target = { zone: "dokkr.test", name: "api", type: "A" as const };
    await provider.addRecords(target, [{ value: "192.0.2.20" }], 300);
    await provider.setRecords(target, [{ value: "192.0.2.21" }]);
    const records = await provider.listRecordSets("dokkr.test", {
      types: ["A"],
    });
    expect(records.find((rrset) => rrset.name === "api")?.records).toEqual([
      { value: "192.0.2.21" },
    ]);
    await provider.removeRecords(target, [{ value: "192.0.2.21" }]);
    expect(
      (await provider.listRecordSets("dokkr.test")).some(
        (rrset) => rrset.name === "api",
      ),
    ).toBe(false);
    expect(fake.state.storageBoxes).toHaveLength(1);
  });
});
