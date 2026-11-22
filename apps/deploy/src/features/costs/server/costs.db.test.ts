import { describe, expect, it } from "vitest";
import { useNetworkingTestWorkspace } from "~/features/networks/server/networking-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("costs overview (database)", () => {
  const t = useNetworkingTestWorkspace(databaseUrl);

  it("prices only the workspace's own resources", async () => {
    const { db, cloud, provider, pricing } = t.get();
    const { getCostOverview } = await import("~/features/costs/server/service");
    const { listServers } = await import("~/features/servers/server/service");
    const owner = await t.createMember();
    const other = await t.createMember();
    const own = await t.createServer(owner, "web-1");
    const foreign = await t.createServer(other, "intruder");
    const spare = await provider.createVolume({
      name: cloud.toHetznerName(other.workspace.id, "spare"),
      sizeGb: 10,
      location: "fsn1",
    });
    await cloud.recordResource(db, {
      workspaceId: other.workspace.id,
      projectId: t.state.projectId,
      kind: "volume",
      data: spare.volume,
      name: "spare",
    });

    const mine = await getCostOverview(
      db,
      { workspaceId: owner.workspace.id, userId: owner.user.id },
      { pricing },
    );
    const theirs = await getCostOverview(
      db,
      { workspaceId: other.workspace.id, userId: other.user.id },
      { pricing },
    );

    expect(mine.prices?.servers.map((server) => server.id)).toEqual([own.id]);
    expect(mine.prices?.others).toEqual([]);
    expect(theirs.prices?.servers.map((server) => server.id)).toEqual([
      foreign.id,
    ]);
    expect(theirs.prices?.others.map((row) => row.name)).toEqual(["spare"]);

    // The same price as the Servers list "Per month" column.
    const [listed] = await listServers(db, owner.workspace.id, {
      providers: () => Promise.reject(new Error("No provider calls.")),
      pricing,
    });
    expect(mine.prices?.servers[0]?.monthlyCents).toBe(listed?.monthlyCents);
    expect(mine.prices?.totalCents).toBe(listed?.monthlyCents);
    expect(mine.prices?.totalCents).toBeGreaterThan(0);
    // Buckets are for the platform owner only.
    expect(mine.bucketCount).toBeNull();
  });
});
