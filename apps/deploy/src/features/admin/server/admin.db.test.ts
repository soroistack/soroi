import { randomUUID } from "node:crypto";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;

const OWNER = "kaareloun@gmail.com";
const HOUR_MS = 3_600_000;
// Markers that must never reach an admin output.
const TOKEN_MARKER = "v1:SECRET-PROJECT-TOKEN-MARKER";
const CIPHER_MARKER = "v1:SECRET-CIPHER-PASS-MARKER";
const ERROR_MARKER = "SECRET-DEPLOY-ERROR-MARKER";

describe.skipIf(!databaseUrl)("superadmin panel (database)", () => {
  let m: Awaited<ReturnType<typeof loadModules>>;
  const created = {
    users: [] as string[],
    workspaces: [] as string[],
    projects: [] as string[],
    resources: [] as string[],
    databases: [] as string[],
    auditEvents: [] as string[],
  };

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const { adminRouter } = await import("~/features/admin/server/router");
    const { getPlatformOverview } =
      await import("~/features/admin/server/platform-overview");
    const authSchema = await import("~/features/accounts/server/auth-schema");
    const { auth } = await import("~/features/accounts/server/auth");
    const workspaces = await import("~/features/workspaces/server/schema");
    const workspaceService =
      await import("~/features/workspaces/server/service");
    const billing = await import("~/features/billing/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { ManagedDatabase } =
      await import("~/features/databases/server/schema");
    const apps = await import("~/features/apps/server/schema");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const accrual = await import("~/features/billing/server/accrual");
    const drizzle = await import("drizzle-orm");
    return {
      db,
      pool,
      trpc,
      createCaller: trpc.createCallerFactory(adminRouter),
      getPlatformOverview,
      authSchema,
      auth,
      workspaces,
      workspaceService,
      billing,
      HetznerProject,
      CloudResource,
      ManagedDatabase,
      apps,
      AuditEvent,
      accrual,
      drizzle,
    };
  }

  function sessionContext(
    session: {
      email: string;
      loginMethod: string | null;
      loginEmail: string | null;
    } | null,
  ): TRPCContext {
    const value = session
      ? ({
          user: {
            id: randomUUID(),
            name: "Someone",
            email: session.email,
            emailVerified: true,
          },
          session: {
            id: randomUUID(),
            userId: "x",
            loginMethod: session.loginMethod,
            loginEmail: session.loginEmail,
          },
        } as unknown as TRPCContext["session"])
      : null;
    return {
      db: m.db,
      headers: new Headers(),
      session: value,
      connectionParams: null,
    };
  }

  const googleOwner = {
    email: OWNER,
    loginMethod: "google",
    loginEmail: OWNER,
  };

  async function createUser(email: string) {
    const id = randomUUID();
    await m.db.insert(m.authSchema.user).values({
      id,
      name: "Seeded",
      email,
      emailVerified: true,
    });
    created.users.push(id);
    return id;
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    // "test" never gets the development bypass, so only Google sessions pass.
    vi.stubEnv("APP_ENV", "test");
    vi.stubEnv("GOOGLE_CLIENT_ID", "123.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "GOCSPX-test");
    vi.stubEnv("ORBIT_MARKUP_PCT", "20");
    m = await loadModules();
  });

  afterAll(async () => {
    const { db, drizzle } = m;
    const { inArray } = drizzle;
    if (created.auditEvents.length > 0)
      await db
        .delete(m.AuditEvent)
        .where(inArray(m.AuditEvent.id, created.auditEvents));
    if (created.databases.length > 0)
      await db
        .delete(m.ManagedDatabase)
        .where(inArray(m.ManagedDatabase.id, created.databases));
    if (created.resources.length > 0)
      await db
        .delete(m.CloudResource)
        .where(inArray(m.CloudResource.id, created.resources));
    if (created.workspaces.length > 0)
      await db
        .delete(m.workspaces.Workspace)
        .where(inArray(m.workspaces.Workspace.id, created.workspaces));
    if (created.projects.length > 0)
      await db
        .delete(m.HetznerProject)
        .where(inArray(m.HetznerProject.id, created.projects));
    if (created.users.length > 0)
      await db
        .delete(m.authSchema.user)
        .where(inArray(m.authSchema.user.id, created.users));
    await m.pool.end();
    vi.unstubAllEnvs();
  });

  describe("access", () => {
    it("opens for the owner with a Google session", async () => {
      const overview = await m
        .createCaller(sessionContext(googleOwner))
        .overview();
      expect(overview.users.total).toBeGreaterThanOrEqual(0);
    });

    it.each([
      [
        "the owner with a password session",
        { email: OWNER, loginMethod: "email", loginEmail: null },
      ],
      [
        "the owner with a GitHub session",
        { email: OWNER, loginMethod: "github", loginEmail: null },
      ],
      [
        "another Google user",
        {
          email: "someone@gmail.com",
          loginMethod: "google",
          loginEmail: "someone@gmail.com",
        },
      ],
      ["a signed-out visitor", null],
    ])("is a 404 for %s", async (_, session) => {
      const caller = m.createCaller(sessionContext(session));
      await expect(caller.overview()).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(
        caller.workspaces.suspend({ workspaceId: randomUUID() }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(caller.activity({})).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    });

    it("stores the login method on a real password sign-in, and that session gets a 404", async () => {
      const email = `${randomUUID()}@example.test`;
      const password = "orbit-test-password-1";
      // Sign-up is off: accounts come from setOwnerAccount, as `pnpm owner:set` makes them.
      const { setOwnerAccount } =
        await import("~/features/accounts/server/owner-account");
      const { hashPassword } = await import("better-auth/crypto");
      await setOwnerAccount(
        m.db,
        { name: "Password user", email, password },
        hashPassword,
      );
      const [row] = await m.db
        .select({ id: m.authSchema.user.id })
        .from(m.authSchema.user)
        .where(m.drizzle.eq(m.authSchema.user.email, email));
      if (!row) throw new Error("sign-up made no user");
      created.users.push(row.id);
      const memberships = await m.db
        .select({ workspaceId: m.workspaces.WorkspaceMember.workspaceId })
        .from(m.workspaces.WorkspaceMember)
        .where(m.drizzle.eq(m.workspaces.WorkspaceMember.userId, row.id));
      created.workspaces.push(...memberships.map((entry) => entry.workspaceId));
      await m.db
        .update(m.authSchema.user)
        .set({ emailVerified: true })
        .where(m.drizzle.eq(m.authSchema.user.id, row.id));

      const { headers } = await m.auth.api.signInEmail({
        body: { email, password },
        returnHeaders: true,
      });
      const cookie = (headers.get("set-cookie") ?? "").split(";")[0] ?? "";
      const context = await m.trpc.createTRPCContext({
        headers: new Headers({ cookie }),
      });
      expect(context.session?.session).toMatchObject({
        loginMethod: "email",
        loginEmail: null,
      });
      await expect(m.createCaller(context).overview()).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    });
  });

  describe("overview", () => {
    it("adds seeded data to the platform aggregates without leaking secrets", async () => {
      const { db, accrual } = m;
      const monthStart = accrual.startOfMonthUtc(new Date());
      // At least two hours into the month, so the one-hour intervals below are over.
      const now = new Date(
        Math.max(Date.now(), monthStart.getTime() + 2 * HOUR_MS),
      );
      const previousMonth = accrual.monthKey(
        accrual.startOfPreviousMonthUtc(now),
      );
      const before = await m.getPlatformOverview(db, now);

      const tag = randomUUID().slice(0, 8);
      const [project] = await db
        .insert(m.HetznerProject)
        .values({
          name: `admin-test-${tag}`,
          encryptedToken: TOKEN_MARKER,
          maxWorkspaces: 4,
        })
        .returning({ id: m.HetznerProject.id });
      if (!project) throw new Error("no project");
      created.projects.push(project.id);

      const ownerId = await createUser(`${tag}-owner@example.test`);
      await createUser(`${tag}-second@example.test`);
      const paying = await m.workspaceService.createPersonalWorkspace(db, {
        id: ownerId,
        name: `Paying ${tag}`,
      });
      created.workspaces.push(paying.id);
      const [suspended] = await db
        .insert(m.workspaces.Workspace)
        .values({
          name: `Suspended ${tag}`,
          status: "suspended",
          hetznerProjectId: project.id,
        })
        .returning({ id: m.workspaces.Workspace.id });
      if (!suspended) throw new Error("no workspace");
      created.workspaces.push(suspended.id);
      await db
        .update(m.workspaces.Workspace)
        .set({ hetznerProjectId: project.id })
        .where(m.drizzle.eq(m.workspaces.Workspace.id, paying.id));

      await db.insert(m.billing.WorkspaceBilling).values({
        workspaceId: paying.id,
        cardStatus: "active",
        spendCapCents: 5000,
        capCeilingCents: 50_000,
        unpaidStage: "past_due",
      });
      const oneHourLater = new Date(monthStart.getTime() + HOUR_MS);
      await db.insert(m.billing.UsageInterval).values([
        {
          workspaceId: paying.id,
          kind: "server",
          resourceRef: `${project.id}:server:${tag}`,
          label: "Server",
          hourlyMillicents: 100_000,
          monthlyCents: 50_000,
          netHourlyMillicents: 80_000,
          netMonthlyCents: 40_000,
          startedAt: monthStart,
          endedAt: oneHourLater,
        },
        {
          // Opened before Orbit stored net prices: the margin estimates it.
          workspaceId: paying.id,
          kind: "volume",
          resourceRef: `${project.id}:volume:${tag}`,
          label: "Volume",
          hourlyMillicents: 60_000,
          monthlyCents: 30_000,
          startedAt: monthStart,
          endedAt: oneHourLater,
        },
        {
          workspaceId: paying.id,
          kind: "primary_ipv4",
          resourceRef: `${project.id}:primary_ip:${tag}`,
          label: "IPv4",
          hourlyMillicents: 1000,
          monthlyCents: 100,
          netHourlyMillicents: 800,
          netMonthlyCents: 80,
          startedAt: monthStart,
        },
      ]);
      await db.insert(m.billing.BillingPeriod).values([
        {
          workspaceId: paying.id,
          month: previousMonth,
          status: "paid",
          totalCents: 1234,
          lines: [],
        },
        {
          workspaceId: suspended.id,
          month: previousMonth,
          status: "failed",
          totalCents: 999,
          lines: [],
        },
      ]);
      await db.insert(m.billing.OneOffInvoice).values({
        workspaceId: paying.id,
        stripeInvoiceId: `in_${tag}`,
        description: "example.com",
        amountCents: 1500,
        taxCents: 330,
        totalCents: 1830,
        status: "paid",
        paidAt: new Date(monthStart.getTime() + HOUR_MS),
      });
      const [server] = await db
        .insert(m.CloudResource)
        .values({
          workspaceId: paying.id,
          hetznerProjectId: project.id,
          kind: "server",
          hetznerId: `9${Date.now()}`,
          name: "web-1",
          hetznerName: "web-1",
          data: {},
        })
        .returning({ id: m.CloudResource.id });
      if (!server) throw new Error("no server");
      created.resources.push(server.id);
      const [database] = await db
        .insert(m.ManagedDatabase)
        .values({
          workspaceId: paying.id,
          name: `db-${tag}`,
          engine: "postgres",
          version: "17",
          status: "available",
          hetznerProjectId: project.id,
          location: "fsn1",
          serverType: "cx22",
          volumeGb: 10,
          port: 5432,
          adminRole: "orbit_admin",
          defaultDatabase: "app",
          encryptedBackupCipherPass: CIPHER_MARKER,
          backupBucket: "orbit-backups",
          backupRepoPath: "/repo",
          backupRetentionDays: 7,
          lastHeartbeatAt: new Date(now.getTime() - HOUR_MS),
        })
        .returning({ id: m.ManagedDatabase.id });
      if (!database) throw new Error("no database");
      created.databases.push(database.id);
      const [app] = await db
        .insert(m.apps.App)
        .values({
          workspaceId: paying.id,
          name: `shop-${tag}`,
          slug: `shop-${tag}`,
          sourceMode: "image",
          build: {} as never,
          port: 3000,
          healthCheckPath: "/",
          memoryMb: 512,
          cpus: 1,
        })
        .returning({ id: m.apps.App.id });
      if (!app) throw new Error("no app");
      await db.insert(m.apps.Deployment).values({
        appId: app.id,
        workspaceId: paying.id,
        number: 1,
        trigger: "manual",
        sourceKind: "image",
        status: "failed",
        error: ERROR_MARKER,
        finishedAt: new Date(now.getTime() - HOUR_MS),
      });
      const [event] = await db
        .insert(m.AuditEvent)
        .values({
          workspaceId: paying.id,
          actorType: "operator",
          actorId: ownerId,
          actorLabel: OWNER,
          type: "workspace.suspended",
          subjectType: "workspace",
          subjectId: paying.id,
          subjectLabel: `Paying ${tag}`,
          ip: "203.0.113.9",
          createdAt: now,
        })
        .returning({ id: m.AuditEvent.id });
      if (!event) throw new Error("no event");
      created.auditEvents.push(event.id);

      const after = await m.getPlatformOverview(db, now);

      expect(after.users.total - before.users.total).toBe(2);
      expect(after.users.last7Days - before.users.last7Days).toBe(2);
      expect(after.workspaces.active - before.workspaces.active).toBe(1);
      expect(after.workspaces.suspended - before.workspaces.suspended).toBe(1);
      expect(after.workspaces.withCard - before.workspaces.withCard).toBe(1);
      expect(
        after.workspaces.unpaid.pastDue - before.workspaces.unpaid.pastDue,
      ).toBe(1);

      // Server 100 + volume 60 + the open IPv4 at 1 cent per started hour, capped at 100.
      const ipHours = Math.ceil(
        (now.getTime() - monthStart.getTime()) / HOUR_MS,
      );
      const ipRevenue = Math.min(100, ipHours);
      const ipCost = Math.min(80, Math.ceil((ipHours * 800) / 1000));
      expect(after.money.monthToDateCents - before.money.monthToDateCents).toBe(
        160 + ipRevenue,
      );
      expect(after.money.projectedCents - before.money.projectedCents).toBe(
        260,
      );
      // Volume cost is estimated from the 20 % markup: floor(60 / 1.2) = 50.
      expect(after.money.margin.costCents - before.money.margin.costCents).toBe(
        80 + 50 + ipCost,
      );
      expect(
        after.money.margin.kinds.find((kind) => kind.kind === "volume")
          ?.estimated,
      ).toBe(true);
      expect(
        after.money.lastMonth.paid.cents - before.money.lastMonth.paid.cents,
      ).toBe(1234);
      expect(
        after.money.lastMonth.failed.count -
          before.money.lastMonth.failed.count,
      ).toBe(1);
      expect(
        after.money.domains.thisMonth.cents -
          before.money.domains.thisMonth.cents,
      ).toBe(1500);

      const seededProject = after.infrastructure.projects.find(
        (entry) => entry.id === project.id,
      );
      expect(seededProject).toMatchObject({
        workspaceCount: 2,
        maxWorkspaces: 4,
        resources: { server: 1 },
        resourceTotal: 1,
        rateLimit: null,
      });
      expect(seededProject?.lastSyncedAt).toBeInstanceOf(Date);

      expect(after.health.silentDatabases.map((entry) => entry.id)).toContain(
        database.id,
      );
      expect(
        after.health.failedDeployments.total -
          before.health.failedDeployments.total,
      ).toBe(1);
      expect(after.health.jobs.length).toBeGreaterThan(0);
      expect(after.activity.operatorActions.map((entry) => entry.id)).toContain(
        event.id,
      );

      const caller = m.createCaller(sessionContext(googleOwner));
      const table = await caller.workspaceTable({ q: `Paying ${tag}` });
      expect(table.rows).toEqual([
        expect.objectContaining({
          id: paying.id,
          ownerEmail: `${tag}-owner@example.test`,
          cardStatus: "active",
          projectedCents: 260,
          resourceCount: 1,
          status: "active",
        }),
      ]);
      const byOwner = await caller.workspaceTable({ q: `${tag}-owner@` });
      expect(byOwner.rows.map((row) => row.id)).toEqual([paying.id]);

      const activity = await caller.activity({ workspaceId: paying.id });
      expect(activity.items.map((item) => item.id)).toEqual([event.id]);

      // No secret reaches any admin output: tokens, cipher passes, deploy errors, IPs.
      const outputs = JSON.stringify([
        await caller.overview(),
        table,
        activity,
        await caller.backupBoxes(),
      ]);
      for (const marker of [
        TOKEN_MARKER,
        CIPHER_MARKER,
        ERROR_MARKER,
        "203.0.113.9",
      ]) {
        expect(outputs).not.toContain(marker);
      }
      expect(outputs).not.toMatch(
        /"[a-zA-Z]*(token|password|secret|cipher|encrypted)[a-zA-Z]*":/i,
      );
    });
  });
});
