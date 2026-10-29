import { randomUUID } from "node:crypto";
import type { Db } from "~/platform/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { user } from "~/features/accounts/server/auth-schema";
import { AuditEvent } from "~/features/audit/server/schema";
import { listAuditEvents, recordEvents } from "~/features/audit/server/service";
import { createPersonalWorkspace } from "~/features/workspaces/server/service";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("audit events (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });

  afterAll(async () => {
    await pool.end();
  });

  async function createWorkspace() {
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Ada", email: `${id}@example.test` });
    return {
      userId: id,
      workspace: await createPersonalWorkspace(db, { id, name: "Ada" }),
    };
  }

  it("pages newest first and only shows the workspace's own events", async () => {
    const mine = await createWorkspace();
    const other = await createWorkspace();
    const event = (workspaceId: string, label: string) => ({
      workspaceId,
      actor: { type: "user" as const, id: mine.userId, label: null },
      type: "operation.executed" as const,
      subject: { type: "workspace" as const, id: workspaceId, label },
      details: { label, hetznerToken: "SECRET" },
    });
    for (let i = 0; i < 5; i++) {
      await recordEvents(db, [event(mine.workspace.id, `e${i}`)]);
    }
    await recordEvents(db, [event(other.workspace.id, "foreign")]);

    const first = await listAuditEvents(db, mine.workspace.id, { limit: 2 });
    const second = await listAuditEvents(db, mine.workspace.id, {
      limit: 2,
      cursor: first.nextCursor,
    });
    const third = await listAuditEvents(db, mine.workspace.id, {
      limit: 2,
      cursor: second.nextCursor,
    });
    const labels = [...first.items, ...second.items, ...third.items].map(
      (item) => item.subjectLabel,
    );
    expect(labels).toEqual(["e4", "e3", "e2", "e1", "e0"]);
    expect(third.nextCursor).toBeNull();
    expect(first.items[0]?.actorName).toBe("Ada");
    expect(JSON.stringify(labels)).not.toContain("foreign");

    const stored = await db
      .select()
      .from(AuditEvent)
      .where(eq(AuditEvent.workspaceId, mine.workspace.id));
    expect(JSON.stringify(stored)).not.toContain("SECRET");
  });

  it("filters by event type and subject", async () => {
    const { workspace, userId } = await createWorkspace();
    await recordEvents(db, [
      {
        workspaceId: workspace.id,
        actor: { type: "user", id: userId, label: null },
        type: "operation.planned",
        subject: { type: "workspace", id: workspace.id, label: "a" },
      },
      {
        workspaceId: workspace.id,
        actor: { type: "system", id: null, label: null },
        type: "workspace.suspended",
        subject: { type: "workspace", id: "other", label: "b" },
      },
    ]);
    const byType = await listAuditEvents(db, workspace.id, {
      type: "workspace.suspended",
    });
    expect(byType.items.map((item) => item.subjectLabel)).toEqual(["b"]);
    const bySubject = await listAuditEvents(db, workspace.id, {
      subjectType: "workspace",
      subjectId: workspace.id,
    });
    expect(bySubject.items.map((item) => item.subjectLabel)).toEqual(["a"]);
  });
});
