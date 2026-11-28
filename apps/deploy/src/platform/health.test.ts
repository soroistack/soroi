import { describe, expect, it } from "vitest";
import { checkHealth } from "~/platform/health";

describe("checkHealth", () => {
  it("is ok when the database answers", async () => {
    const result = await checkHealth({
      pingDatabase: () => Promise.resolve({ rows: [{ "?column?": 1 }] }),
      agentBuilt: () => Promise.resolve(true),
    });
    expect(result).toEqual({
      status: 200,
      body: { status: "ok", database: "ok", agent: "ok" },
    });
  });

  it("is down with 503 and no error text when the database fails", async () => {
    const result = await checkHealth({
      pingDatabase: () =>
        Promise.reject(
          new Error('password authentication failed for user "dokkr"'),
        ),
      agentBuilt: () => Promise.resolve(true),
    });
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      status: "down",
      database: "down",
      agent: "ok",
    });
    expect(JSON.stringify(result.body)).not.toContain("password");
  });

  it("is down when the database hangs", async () => {
    const result = await checkHealth({
      pingDatabase: () => new Promise<never>(() => undefined),
      agentBuilt: () => Promise.resolve(false),
      timeoutMs: 10,
    });
    expect(result.body).toEqual({
      status: "down",
      database: "down",
      agent: "missing",
    });
  });

  it("stays ok but reports a missing agent", async () => {
    const result = await checkHealth({
      pingDatabase: () => Promise.resolve(),
      agentBuilt: () => Promise.reject(new Error("EACCES")),
    });
    expect(result.status).toBe(200);
    expect(result.body.agent).toBe("missing");
  });
});
