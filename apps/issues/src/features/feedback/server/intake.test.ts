import { randomUUID } from "node:crypto";
import { newKeyPair } from "@soroi/suite/project-keys";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleFeedback } from "~/features/feedback/server/intake";
import { allowHit } from "~/features/feedback/server/rate-limit";
import {
  feedbackProjects,
  setFeedbackTeam,
} from "~/features/feedback/server/service";
import { findIssues, issueByRef } from "~/features/issues/server/service";
import {
  createTeam,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";

// Soroi Account owns this table. The test database has no Account.
beforeAll(async () => {
  await pool.query("create schema if not exists keys");
  await pool.query(`create table if not exists keys.project_keys (
    id uuid primary key default gen_random_uuid(), workspace_id uuid not null, name text not null,
    public_key text not null unique, secret_hash text not null unique, secret_hint text not null,
    products text[] not null, created_by uuid, created_at timestamptz not null default now(),
    last_used_at timestamptz, revoked_at timestamptz)`);
});

afterAll(async () => {
  await pool.end();
});

async function project(products = ["errors", "analytics"]) {
  const userId = randomUUID();
  const workspaceId = randomUUID();
  const { publicKey, secretHash, secretHint } = newKeyPair();
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [
    userId,
    `${userId}@soroi.test`,
  ]);
  await pool.query(
    "insert into auth.workspaces (id, name) values ($1, 'Web')",
    [workspaceId],
  );
  await pool.query(
    "insert into auth.members (workspace_id, user_id, role) values ($1, $2, 'owner')",
    [workspaceId, userId],
  );
  const { rows } = await pool.query<{ id: string }>(
    `insert into keys.project_keys (workspace_id, name, public_key, secret_hash, secret_hint, products, created_by)
     values ($1, 'Shop', $2, $3, $4, $5, $6) returning id`,
    [workspaceId, publicKey, secretHash, secretHint, products, userId],
  );
  return { workspaceId, publicKey, projectId: rows[0]?.id ?? "" };
}

const send = (publicKey: string, body: unknown, ip = "192.0.2.1") =>
  handleFeedback(
    new Request(`http://issues.test/api/sdk/feedback?key=${publicKey}`, {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const all = { includeClosed: true, limit: 50 };

describe("feedback intake", () => {
  it("makes a Triage issue in the first team and says nothing about it", async () => {
    const { workspaceId, publicKey } = await project();
    const response = await send(publicKey, {
      kind: "bug",
      message: "Export fails\n![x](https://evil.example/pixel.png)",
      email: "ann@example.com",
      tags: { url: "/orders", "bad key!": "x" },
      lastEventId: "7f0c-11",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    const { states, labels } = await workspaceOverview(workspaceId);
    expect(states[0]).toMatchObject({ name: "Triage", kind: "triage" });
    const created = await issueByRef(workspaceId, "WEB-1");
    expect(created).toMatchObject({
      title: "Export fails",
      description: "",
      stateId: states[0]?.id,
      labelIds: [labels.find((l) => l.name === "Bug")?.id],
      feedback: {
        kind: "bug",
        message: "Export fails\n![x](https://evil.example/pixel.png)",
        email: "ann@example.com",
        source: "Shop",
        tags: { url: "/orders" },
        lastEventId: "7f0c11",
      },
    });
    expect(
      await findIssues(workspaceId, { ...all, text: "evil.example" }),
    ).toHaveLength(1);
  });

  it("follows the team setting, and stores nothing when feedback is off", async () => {
    const { workspaceId, publicKey, projectId } = await project();
    await send(publicKey, { kind: "idea", message: "Dark mode" });
    const app = await createTeam(workspaceId, { name: "Mobile", key: "APP" });
    await setFeedbackTeam(workspaceId, { projectId, teamId: app?.id ?? "" });
    await send(publicKey, { kind: "idea", message: "Sort by date" });
    expect((await issueByRef(workspaceId, "APP-1")).title).toBe("Sort by date");

    await setFeedbackTeam(workspaceId, { projectId, teamId: null });
    const refused = await send(publicKey, { kind: "idea", message: "More" });
    expect(refused.status).toBe(403);
    expect(await findIssues(workspaceId, all)).toHaveLength(2);
    expect(await feedbackProjects(workspaceId)).toEqual([
      { id: projectId, name: "Shop", teamId: null },
    ]);
  });

  it("lets nobody point a project of another workspace at their team", async () => {
    const mine = await project();
    const theirs = await project();
    await send(mine.publicKey, { kind: "idea", message: "x" });
    const { teams } = await workspaceOverview(mine.workspaceId);
    await expect(
      setFeedbackTeam(mine.workspaceId, {
        projectId: theirs.projectId,
        teamId: teams[0]?.id ?? "",
      }),
    ).rejects.toThrow("Unknown project");
  });

  it("refuses wrong keys without naming the project, bad bodies and big ones", async () => {
    const analyticsOnly = await project(["analytics"]);
    const refused = await send(analyticsOnly.publicKey, {
      kind: "bug",
      message: "x",
    });
    expect(refused.status).toBe(403);
    expect(await refused.text()).not.toContain("Shop");
    expect((await send("pk_unknown", {})).status).toBe(401);

    const { workspaceId, publicKey } = await project();
    expect((await send(publicKey, "not json")).status).toBe(400);
    expect(
      (await send(publicKey, { kind: "bug", message: " \0 " })).status,
    ).toBe(400);
    expect(
      (await send(publicKey, { kind: "bug", message: "x".repeat(70_000) }))
        .status,
    ).toBe(413);
    expect(await findIssues(workspaceId, all)).toHaveLength(0);
  });

  it("keeps every word of a long report", async () => {
    const { workspaceId, publicKey } = await project();
    const message = `Export fails\n${"log line\n".repeat(5_000)}The cause is on this last line.`;
    expect((await send(publicKey, { kind: "bug", message })).status).toBe(200);
    const { feedback } = await issueByRef(workspaceId, "WEB-1");
    expect(feedback?.message).toBe(message);
  });

  it("stops reading a body without a length at the limit", async () => {
    const { publicKey } = await project();
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 16 * 1024;
        controller.enqueue(new Uint8Array(16 * 1024));
        if (sent >= 8 * 1024 * 1024) controller.close();
      },
    });
    const response = await handleFeedback(
      new Request(`http://issues.test/api/sdk/feedback?key=${publicKey}`, {
        method: "POST",
        body,
        duplex: "half",
      } as RequestInit),
    );
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(256 * 1024);
  });

  it("takes the address from the proxy, not from the sender", async () => {
    const { publicKey } = await project();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const forged = `198.51.100.${i}, 192.0.2.1`;
      const response = await send(
        publicKey,
        { kind: "idea", message: "x" },
        forged,
      );
      statuses.push(response.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it("does not let one address use up the limit of the project", async () => {
    const { publicKey } = await project();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (let minute = 0; minute < 25; minute++) {
        for (let i = 0; i < 5; i++) await send(publicKey, {});
        vi.advanceTimersByTime(61_000);
      }
      const other = await send(
        publicKey,
        { kind: "bug", message: "x" },
        "192.0.2.2",
      );
      expect(other.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the hour limit when many addresses fill the memory", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const hour = 60 * 60_000;
      expect(allowHit("project", 1, hour)).toBe(true);
      vi.advanceTimersByTime(2 * 60_000);
      for (let i = 0; i < 10_001; i++) allowHit(`address ${i}`, 5, 60_000);
      expect(allowHit("project", 1, hour)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("limits one address to 5 a minute", async () => {
    const { publicKey } = await project();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const response = await send(publicKey, { kind: "idea", message: "x" });
      statuses.push(response.status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    const other = await send(
      publicKey,
      { kind: "idea", message: "x" },
      "192.0.2.2",
    );
    expect(other.status).toBe(200);
  });
});
