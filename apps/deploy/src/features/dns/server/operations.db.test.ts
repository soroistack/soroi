import { describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("DNS operations (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let counter = 0;
  const domain = () => `dokkr-${Date.now().toString(36)}-${(counter += 1)}.com`;

  async function zoneRow(workspaceId: string, name: string) {
    const { db, cloud } = t.get();
    const zones = await cloud.listResources(db, workspaceId, "zone");
    const zone = zones.find((entry) => entry.name === name);
    if (!zone) throw new Error(`No zone ${name}.`);
    return zone;
  }

  it("creates a free zone with its real name and pending delegation", async () => {
    const { db } = t.get();
    const member = await t.createMember();
    const name = domain();
    const created = await t.runOk(member, "zone.create", { name });
    expect(created.decision).toEqual({ outcome: "auto" });
    expect(created.plan).toMatchObject({ paid: false, destructive: false });
    const zone = await zoneRow(member.workspace.id, name);
    expect(zone.hetznerName).toBe(name);
    const { getDnsZone, listDnsZones } =
      await import("~/features/dns/server/service");
    expect(await listDnsZones(db, member.workspace.id)).toMatchObject([
      { name, status: "pending_delegation", recordSetCount: 2 },
    ]);
    const detail = await getDnsZone(db, member.workspace.id, zone.id);
    expect(detail?.nameservers.assigned.length).toBeGreaterThan(0);
    expect(detail?.recordSets.every((set) => set.managed)).toBe(true);
  });

  it("refuses Soroi Deploy's domain and domains another workspace hosts", async () => {
    const owner = await t.createMember();
    const other = await t.createMember();
    const name = domain();
    await t.runOk(owner, "zone.create", { name });
    await expect(t.run(other, "zone.create", { name })).rejects.toThrow(
      /already a zone in Soroi Deploy/,
    );
    await expect(
      t.run(other, "zone.create", { name: `shop.${name}` }),
    ).rejects.toThrow(/already a zone in Soroi Deploy/);
    await expect(
      t.run(other, "zone.create", { name: "dokkr.dev" }),
    ).rejects.toThrow(/cannot host dokkr\.dev/);
  });

  it("holds an agent's replaced record and new MX, NS, CAA and TXT records for approval", async () => {
    const member = await t.createMember();
    const name = domain();
    await t.runOk(member, "zone.create", { name });
    const zone = await zoneRow(member.workspace.id, name);
    const outcomeOf = async (type: string, value: string) => {
      const { db, operations, deps } = t.get();
      const planned = await operations.runOperation(
        db,
        {
          workspace: member.workspace,
          actor: { ...t.mcpContext(member).actor, scope: "write" },
          operation: "dns_record.set",
          input: { zoneId: zone.id, name: "www", type, values: [value] },
        },
        deps,
      );
      return planned.ok ? planned.decision.outcome : planned.message;
    };

    expect(await outcomeOf("A", "192.0.2.1")).toBe("auto");
    expect(await outcomeOf("A", "192.0.2.2")).toBe("await_approval");
    for (const [type, value] of [
      ["MX", "10 mail.example.org."],
      ["NS", "ns1.example.org."],
      ["CAA", '0 issue "letsencrypt.org"'],
      ["TXT", "v=spf1 -all"],
    ] as const) {
      expect(await outcomeOf(type, value)).toBe("await_approval");
    }
  });

  it("sets, updates, imports and deletes records and frees the name on delete", async () => {
    const { db } = t.get();
    const member = await t.createMember();
    const other = await t.createMember();
    const name = domain();
    await t.runOk(member, "zone.create", { name });
    const zone = await zoneRow(member.workspace.id, name);
    const server = await t.createServer(member, "web-1");
    const { readZoneRecordSets, getDnsZone } =
      await import("~/features/dns/server/service");

    const added = await t.runOk(member, "dns_record.set", {
      zoneId: zone.id,
      name: "www",
      type: "A",
      ttl: 300,
      values: [server.data.ipv4],
    });
    expect(added.plan.summary).toBe(`Add A record www.${name}`);
    await t.runOk(member, "dns_record.set", {
      zoneId: zone.id,
      name: "www",
      type: "A",
      ttl: null,
      values: ["192.0.2.7"],
    });
    await t.runOk(member, "dns_record.set", {
      zoneId: zone.id,
      name: "@",
      type: "TXT",
      values: ["v=spf1 -all"],
    });
    let sets = (await readZoneRecordSets(db, zone.id)) ?? [];
    expect(sets.find((set) => set.name === "www")).toMatchObject({
      ttl: null,
      records: [{ value: "192.0.2.7" }],
    });
    expect(sets.find((set) => set.type === "TXT")?.records).toEqual([
      { value: '"v=spf1 -all"' },
    ]);
    await expect(
      t.run(member, "dns_record.set", {
        zoneId: zone.id,
        name: "www",
        type: "CNAME",
        values: ["example.org"],
      }),
    ).rejects.toThrow(/CNAME cannot share its name/);

    const removed = await t.runOk(member, "dns_record.delete", {
      zoneId: zone.id,
      name: "www",
      type: "A",
    });
    expect(removed.plan.destructive).toBe(true);
    await expect(
      t.run(member, "dns_record.delete", {
        zoneId: zone.id,
        name: "@",
        type: "NS",
      }),
    ).rejects.toThrow(/own NS records stay/);

    const imported = await t.runOk(member, "zone.import", {
      zoneId: zone.id,
      zonefile: "api 600 IN A 192.0.2.20\napi 600 IN A 192.0.2.21\n",
    });
    expect(imported.plan.destructive).toBe(true);
    sets = (await readZoneRecordSets(db, zone.id)) ?? [];
    expect(sets.map((set) => `${set.name}/${set.type}`).sort()).toEqual([
      "@/NS",
      "@/SOA",
      "api/A",
    ]);

    await expect(
      t.run(other, "zone.delete", { zoneId: zone.id }),
    ).rejects.toMatchObject({ message: "Zone not found." });
    const deleted = await t.runOk(member, "zone.delete", { zoneId: zone.id });
    expect(deleted.plan.destructive).toBe(true);
    expect(await getDnsZone(db, member.workspace.id, zone.id)).toBeNull();
    await t.runOk(other, "zone.create", { name });
  });

  it("scopes the MCP tools to the workspace", async () => {
    const owner = await t.createMember();
    const other = await t.createMember();
    const name = domain();
    await t.runOk(owner, "zone.create", { name });
    const zone = await zoneRow(owner.workspace.id, name);
    const { listDnsZonesTool, getDnsZoneTool } =
      await import("~/features/dns/server/mcp-tools");
    expect(
      (await listDnsZonesTool.run(t.mcpContext(owner), {})).data,
    ).toMatchObject([{ id: zone.id, name }]);
    expect((await listDnsZonesTool.run(t.mcpContext(other), {})).data).toEqual(
      [],
    );
    await expect(
      getDnsZoneTool.run(t.mcpContext(other), { zoneId: zone.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const own = await getDnsZoneTool.run(t.mcpContext(owner), {
      zoneId: zone.id,
    });
    expect(own.data).not.toHaveProperty("servers");
  });
});
