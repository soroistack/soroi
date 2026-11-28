import type { MoveFacts } from "~/features/apps/app-move";
import { describe, expect, it } from "vitest";
import {
  decideMove,
  isSwitched,
  MOVE_PHASE_TIMEOUT_MS,
  movePhases,
} from "~/features/apps/app-move";

const ALL = movePhases({ database: true, volume: true, deployed: true });

function facts(patch: Partial<MoveFacts> = {}): MoveFacts {
  return {
    status: "running",
    phase: "export",
    phases: ALL,
    commands: [{ status: "done", error: null }],
    deployment: null,
    target: { database: null, instance: null },
    phaseAgeMs: 1000,
    ...patch,
  };
}

describe("movePhases", () => {
  it("copies data with the app stopped when it has a database or a folder", () => {
    expect(ALL).toEqual([
      "prepare_target",
      "stop_source",
      "export",
      "import",
      "deploy",
      "switch",
      "cleanup",
    ]);
    expect(
      movePhases({ database: false, volume: true, deployed: true }),
    ).toEqual([
      "stop_source",
      "export",
      "import",
      "deploy",
      "switch",
      "cleanup",
    ]);
  });

  it("keeps an app without data serving until the switch", () => {
    expect(
      movePhases({ database: false, volume: false, deployed: true }),
    ).toEqual(["deploy", "switch", "cleanup"]);
  });

  it("stops nothing for an app that never ran", () => {
    expect(
      movePhases({ database: true, volume: false, deployed: false }),
    ).toEqual([
      "prepare_target",
      "export",
      "import",
      "deploy",
      "switch",
      "cleanup",
    ]);
  });

  it("counts only the cleanup as after the switch", () => {
    expect(ALL.filter(isSwitched)).toEqual(["cleanup"]);
  });
});

describe("decideMove", () => {
  it("waits while a command runs and moves on when every command is done", () => {
    expect(
      decideMove(facts({ commands: [{ status: "sent", error: null }] })),
    ).toEqual({ kind: "wait" });
    expect(decideMove(facts())).toEqual({ kind: "next", phase: "import" });
    expect(decideMove(facts({ phase: "cleanup" }))).toEqual({ kind: "done" });
  });

  it("fails with the agent's error", () => {
    expect(
      decideMove(
        facts({
          commands: [
            { status: "done", error: null },
            { status: "failed", error: "pg_dump: out of disk" },
          ],
        }),
      ),
    ).toEqual({
      kind: "fail",
      reason:
        "Copying the data off the old server failed: pg_dump: out of disk",
    });
  });

  it("fails a phase that waits too long", () => {
    const decision = decideMove(
      facts({
        commands: [{ status: "pending", error: null }],
        phaseAgeMs: MOVE_PHASE_TIMEOUT_MS.export + 1,
      }),
    );
    expect(decision.kind).toBe("fail");
  });

  it("waits for the new database and its Postgres to be ready", () => {
    const base = {
      phase: "prepare_target" as const,
      commands: [{ status: "done" as const, error: null }],
    };
    expect(
      decideMove(
        facts({
          ...base,
          target: {
            database: { status: "ready", message: null },
            instance: { status: "provisioning", message: null },
          },
        }),
      ),
    ).toEqual({ kind: "wait" });
    expect(
      decideMove(
        facts({
          ...base,
          target: {
            database: { status: "ready", message: null },
            instance: { status: "ready", message: null },
          },
        }),
      ),
    ).toEqual({ kind: "next", phase: "stop_source" });
    expect(
      decideMove(
        facts({
          ...base,
          target: {
            database: { status: "creating", message: null },
            instance: { status: "failed", message: "Postgres did not start." },
          },
        }),
      ),
    ).toMatchObject({ kind: "fail", reason: /Postgres did not start/ });
  });

  it("follows the deployment in the deploy phase", () => {
    const deploy = { phase: "deploy" as const, commands: [] };
    expect(
      decideMove(
        facts({ ...deploy, deployment: { status: "building", error: null } }),
      ),
    ).toEqual({ kind: "wait" });
    expect(
      decideMove(
        facts({ ...deploy, deployment: { status: "live", error: null } }),
      ),
    ).toEqual({ kind: "next", phase: "switch" });
    expect(
      decideMove(
        facts({
          ...deploy,
          deployment: { status: "failed", error: "health check failed" },
        }),
      ),
    ).toMatchObject({ kind: "fail", reason: /health check failed/ });
    // An app that never ran has nothing to deploy.
    expect(decideMove(facts({ ...deploy, deployment: null }))).toEqual({
      kind: "next",
      phase: "switch",
    });
  });

  it("ends a rollback once the old server runs the app again", () => {
    const rollback = {
      status: "rolling_back" as const,
      phase: "rollback" as const,
    };
    expect(
      decideMove(
        facts({ ...rollback, commands: [{ status: "sent", error: null }] }),
      ),
    ).toEqual({ kind: "wait" });
    expect(decideMove(facts({ ...rollback }))).toEqual({ kind: "rolled_back" });
    expect(decideMove(facts({ ...rollback, commands: [] }))).toEqual({
      kind: "rolled_back",
    });
    expect(
      decideMove(
        facts({
          ...rollback,
          commands: [{ status: "failed", error: "no such container" }],
        }),
      ),
    ).toMatchObject({ kind: "fail", reason: /did not start again/ });
  });

  it("does nothing for a move that ended or waits for a retry", () => {
    for (const status of ["done", "rolled_back", "failed"] as const) {
      expect(decideMove(facts({ status }))).toEqual({ kind: "wait" });
    }
  });
});
