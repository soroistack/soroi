import { randomUUID } from "node:crypto";
import type { ServerCatalogData } from "~/features/servers/server/catalog";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;

const MINUTE = 60_000;
const DAY = 86_400_000;

describe.skipIf(!databaseUrl)("server stock history (database)", () => {
  // Own server type names, so the test touches only its own rows in a shared database.
  const typeName = `zz${randomUUID().slice(0, 8)}`;
  const otherType = `${typeName}-b`;
  const now = new Date(Math.floor(Date.now() / MINUTE) * MINUTE);
  const at = (minutes: number) => new Date(now.getTime() + minutes * MINUTE);
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const stock = await import("~/features/servers/server/stock-history");
    const { serversRouter } = await import("~/features/servers/server/router");
    const { ServerTypeStock, ServerTypeStockSpell } =
      await import("~/features/servers/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const drizzle = await import("drizzle-orm");
    return {
      db,
      pool,
      trpc,
      stock,
      createCaller: trpc.createCallerFactory(serversRouter),
      ServerTypeStock,
      ServerTypeStockSpell,
      workspaces,
      Workspace,
      user,
      drizzle,
    };
  }

  function catalog(stock: Record<string, boolean>): ServerCatalogData {
    const names = [
      ...new Set(Object.keys(stock).map((key) => key.split("|")[0] ?? "")),
    ];
    return {
      images: [],
      serverTypes: names.map((name, index) => ({
        id: 900_000 + index,
        name,
        description: name,
        category: null,
        cores: 2,
        memoryGb: 4,
        diskGb: 40,
        architecture: "x86",
        cpuType: "shared",
        storageType: "local",
        deprecation: null,
        locations: Object.entries(stock)
          .filter(([key]) => key.startsWith(`${name}|`))
          .map(([key, available]) => ({
            location: key.split("|")[1] ?? "",
            available,
            recommended: false,
            deprecation: null,
          })),
      })),
    };
  }

  async function spellsOf(serverType: string, location: string) {
    const { db, ServerTypeStockSpell: Spell, drizzle } = modules;
    return db
      .select({ startedAt: Spell.startedAt, endedAt: Spell.endedAt })
      .from(Spell)
      .where(
        drizzle.and(
          drizzle.eq(Spell.serverType, serverType),
          drizzle.eq(Spell.location, location),
        ),
      )
      .orderBy(Spell.startedAt);
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await loadModules();
  });

  afterAll(async () => {
    const { db, drizzle, pool, ServerTypeStock, ServerTypeStockSpell } =
      modules;
    const types = [typeName, otherType];
    await db
      .delete(ServerTypeStockSpell)
      .where(drizzle.inArray(ServerTypeStockSpell.serverType, types));
    await db
      .delete(ServerTypeStock)
      .where(drizzle.inArray(ServerTypeStock.serverType, types));
    if (workspaceIds.length > 0)
      await db
        .delete(modules.Workspace)
        .where(drizzle.inArray(modules.Workspace.id, workspaceIds));
    if (userIds.length > 0)
      await db
        .delete(modules.user)
        .where(drizzle.inArray(modules.user.id, userIds));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("opens a spell when stock appears and closes it when stock runs out", async () => {
    const { db, stock } = modules;
    const key = `${typeName}|hel1`;
    const quiet = `${typeName}|fsn1`;
    await stock.recordStock(
      db,
      catalog({ [key]: false, [quiet]: false }),
      at(-60),
    );
    expect(await spellsOf(typeName, "hel1")).toEqual([]);

    await stock.recordStock(
      db,
      catalog({ [key]: true, [quiet]: false }),
      at(-50),
    );
    await stock.recordStock(
      db,
      catalog({ [key]: true, [quiet]: false }),
      at(-48),
    );
    expect(await spellsOf(typeName, "hel1")).toEqual([
      { startedAt: at(-50), endedAt: null },
    ]);

    await stock.recordStock(
      db,
      catalog({ [key]: false, [quiet]: false }),
      at(-40),
    );
    await stock.recordStock(
      db,
      catalog({ [key]: true, [quiet]: false }),
      at(-20),
    );
    expect(await spellsOf(typeName, "hel1")).toEqual([
      { startedAt: at(-50), endedAt: at(-40) },
      { startedAt: at(-20), endedAt: null },
    ]);
    expect(await spellsOf(typeName, "fsn1")).toEqual([]);
  });

  it("opens a spell from the stock row when an in-stock pair has none", async () => {
    const { db, stock, ServerTypeStock } = modules;
    await db.insert(ServerTypeStock).values({
      serverType: otherType,
      location: "nbg1",
      available: true,
      lastAvailableAt: at(-30),
      lastAvailableSince: at(-90),
      firstCheckedAt: at(-120),
      checkedAt: at(-30),
    });
    await stock.recordStock(
      db,
      catalog({ [`${otherType}|nbg1`]: true }),
      at(-28),
    );
    expect(await spellsOf(otherType, "nbg1")).toEqual([
      { startedAt: at(-90), endedAt: null },
    ]);
  });

  it("prunes spells that ended more than 30 days ago", async () => {
    const { db, stock, ServerTypeStockSpell } = modules;
    await db.insert(ServerTypeStockSpell).values([
      {
        serverType: otherType,
        location: "hel1",
        startedAt: new Date(now.getTime() - 32 * DAY),
        endedAt: new Date(now.getTime() - 31 * DAY),
      },
      {
        serverType: otherType,
        location: "hel1",
        startedAt: new Date(now.getTime() - 29 * DAY),
        endedAt: new Date(now.getTime() - 28 * DAY),
      },
    ]);
    await stock.recordStock(db, catalog({ [`${otherType}|hel1`]: false }), now);
    expect(await spellsOf(otherType, "hel1")).toEqual([
      {
        startedAt: new Date(now.getTime() - 29 * DAY),
        endedAt: new Date(now.getTime() - 28 * DAY),
      },
    ]);
  });

  it("returns the last 7 days of spells, newest first, through the router", async () => {
    const { db, ServerTypeStockSpell } = modules;
    await db.insert(ServerTypeStockSpell).values([
      {
        serverType: typeName,
        location: "ash",
        startedAt: new Date(now.getTime() - 9 * DAY),
        endedAt: new Date(now.getTime() - 8 * DAY),
      },
      {
        serverType: typeName,
        location: "ash",
        startedAt: new Date(now.getTime() - 7 * DAY - 60 * MINUTE),
        endedAt: new Date(now.getTime() - 7 * DAY + 30 * MINUTE),
      },
      {
        serverType: typeName,
        location: "ash",
        startedAt: new Date(now.getTime() - DAY),
        endedAt: new Date(now.getTime() - DAY + 10 * MINUTE),
      },
    ]);

    const id = randomUUID();
    const account = { id, name: "Stock", email: `${id}@example.test` };
    await db.insert(modules.user).values(account);
    userIds.push(id);
    const workspace = await modules.workspaces.createPersonalWorkspace(
      db,
      account,
    );
    workspaceIds.push(workspace.id);
    const headers = new Headers();
    headers.set(modules.trpc.WORKSPACE_HEADER, workspace.id);
    const caller = modules.createCaller({
      db,
      headers,
      session: {
        user: { ...account, emailVerified: true },
        session: { userId: id },
      } as unknown as TRPCContext["session"],
      connectionParams: null,
    });

    const history = await caller.stockHistory({
      serverType: typeName.toUpperCase(),
      location: "ash",
    });
    expect(history.trackedSince).toBeNull();
    expect(history.availableNow).toBe(false);
    expect(history.spells).toEqual([
      {
        startedAt: new Date(now.getTime() - DAY),
        endedAt: new Date(now.getTime() - DAY + 10 * MINUTE),
      },
      {
        startedAt: new Date(now.getTime() - 7 * DAY - 60 * MINUTE),
        endedAt: new Date(now.getTime() - 7 * DAY + 30 * MINUTE),
      },
    ]);

    const tracked = await caller.stockHistory({
      serverType: typeName,
      location: "hel1",
    });
    expect(tracked).toMatchObject({
      trackedSince: at(-60),
      availableNow: true,
      lastSeenAt: at(-20),
    });
    expect(tracked.spells).toHaveLength(2);

    await expect(
      caller.stockHistory({ serverType: "cx22; drop", location: "hel1" }),
    ).rejects.toThrow();
    await expect(
      caller.stockHistory({
        serverType: typeName,
        location: "mars1" as "hel1",
      }),
    ).rejects.toThrow();
  });
});
