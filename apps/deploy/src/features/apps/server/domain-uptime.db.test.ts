import { randomUUID } from "node:crypto";
import type { UptimeFetch } from "~/features/apps/server/domain-uptime";
import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { checkDomainUptime } from "~/features/apps/server/domain-uptime";
import { App, AppDomain } from "~/features/apps/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

function tlsError() {
  return new TypeError("fetch failed", {
    cause: { code: "ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR" },
  });
}

describe.skipIf(!databaseUrl)("checkDomainUptime (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const workspaceIds: string[] = [];
  const now = new Date("2026-11-26T10:00:00Z");

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    await pool.end();
  });

  async function createApp(
    status: "live" | "stopped",
    domains: { name: string; status: "pending_dns" | "active" | "error" }[],
  ) {
    const [workspace] = await db
      .insert(Workspace)
      .values({ name: `${prefix} workspace` })
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    workspaceIds.push(workspace.id);
    const [app] = await db
      .insert(App)
      .values({
        workspaceId: workspace.id,
        name: "shop",
        slug: "shop",
        sourceMode: "image",
        port: 3000,
        memoryMb: 256,
        cpus: 0.5,
        healthCheckPath: "/up",
        status,
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
      })
      .returning();
    if (!app) throw new Error("No app row.");
    await db.insert(AppDomain).values(
      domains.map((domain) => ({
        workspaceId: workspace.id,
        appId: app.id,
        domain: `${domain.name}.${prefix}.example`,
        dnsMode: "external" as const,
        status: domain.status,
      })),
    );
    return app;
  }

  async function domainsOf(appId: string) {
    const rows = await db
      .select({
        domain: AppDomain.domain,
        status: AppDomain.status,
        statusMessage: AppDomain.statusMessage,
      })
      .from(AppDomain)
      .where(eq(AppDomain.appId, appId));
    const byLabel: Record<string, (typeof rows)[number] | undefined> = {};
    for (const row of rows) byLabel[row.domain.split(".")[0] ?? ""] = row;
    return byLabel;
  }

  // Answers by the first label of the host. Hosts of other tests answer 200.
  function fakeFetch(answers: Record<string, number | Error>) {
    const urls: string[] = [];
    const fetch: UptimeFetch = (url) => {
      urls.push(url);
      const label = new URL(url).hostname.split(".")[0] ?? "";
      const answer = answers[label] ?? 200;
      return answer instanceof Error
        ? Promise.reject(answer)
        : Promise.resolve(new Response(null, { status: answer }));
    };
    return { fetch, urls };
  }

  it("marks domains that stop answering as not reachable, and back when they answer", async () => {
    const app = await createApp("live", [
      { name: "up", status: "active" },
      { name: "crash", status: "active" },
      { name: "nocert", status: "active" },
      { name: "missing", status: "active" },
      { name: "back", status: "error" },
      { name: "waiting", status: "pending_dns" },
    ]);
    const fake = fakeFetch({
      crash: 502,
      nocert: tlsError(),
      missing: 404,
      waiting: 502,
    });

    await checkDomainUptime(db, { fetch: fake.fetch, now });

    const domains = await domainsOf(app.id);
    expect(domains.up).toMatchObject({ status: "active", statusMessage: null });
    expect(domains.crash).toMatchObject({
      status: "error",
      statusMessage: "The app answers with HTTP 502.",
    });
    expect(domains.nocert?.status).toBe("error");
    expect(domains.nocert?.statusMessage).toMatch(/no valid certificate/);
    expect(domains.missing?.status).toBe("active");
    expect(domains.back).toMatchObject({
      status: "active",
      statusMessage: null,
    });
    expect(domains.waiting?.status).toBe("pending_dns");
    expect(fake.urls).toContain(`https://up.${prefix}.example/up`);
    expect(fake.urls.some((url) => url.includes(`waiting.${prefix}`))).toBe(
      false,
    );
  });

  it("tries a failed domain once more before marking it", async () => {
    const app = await createApp("live", [{ name: "blip", status: "active" }]);
    let calls = 0;
    const fetch: UptimeFetch = (url) => {
      if (!url.includes(`blip.${prefix}`)) {
        return Promise.resolve(new Response(null, { status: 200 }));
      }
      calls += 1;
      return calls === 1
        ? Promise.reject(tlsError())
        : Promise.resolve(new Response(null, { status: 200 }));
    };

    await checkDomainUptime(db, { fetch, now });

    expect(calls).toBe(2);
    expect((await domainsOf(app.id)).blip?.status).toBe("active");
  });

  it("leaves domains of stopped apps alone", async () => {
    const app = await createApp("stopped", [
      { name: "asleep", status: "active" },
    ]);
    const fake = fakeFetch({ asleep: 502 });

    await checkDomainUptime(db, { fetch: fake.fetch, now });

    expect((await domainsOf(app.id)).asleep?.status).toBe("active");
  });
});
