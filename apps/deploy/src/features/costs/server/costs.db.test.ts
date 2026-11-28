import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";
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

  it("adds Dokkr's own server for the platform owner only", async () => {
    const { db, pricing } = t.get();
    const { getCostOverview } = await import("~/features/costs/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { eq } = await import("drizzle-orm");
    const member = await t.createMember();
    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, SUPERADMIN_EMAIL));
    const ownerId = existing?.id ?? randomUUID();
    if (!existing) {
      await db.insert(user).values({
        id: ownerId,
        name: "Owner",
        email: SUPERADMIN_EMAIL,
        emailVerified: true,
      });
    }
    const dokkrServer = { serverType: "cx23", location: "fsn1" };

    try {
      const owner = await getCostOverview(
        db,
        { workspaceId: member.workspace.id, userId: ownerId },
        { pricing, dokkrServer },
      );
      const stranger = await getCostOverview(
        db,
        { workspaceId: member.workspace.id, userId: member.user.id },
        { pricing, dokkrServer },
      );
      const unset = await getCostOverview(
        db,
        { workspaceId: member.workspace.id, userId: ownerId },
        { pricing, dokkrServer: null },
      );

      expect(owner.dokkrServer).toMatchObject(dokkrServer);
      expect(owner.dokkrServer?.monthlyCents).toBeGreaterThan(0);
      expect(stranger.dokkrServer).toBeNull();
      expect(unset.dokkrServer).toBeNull();
    } finally {
      if (!existing) await db.delete(user).where(eq(user.id, ownerId));
    }
  });
});
