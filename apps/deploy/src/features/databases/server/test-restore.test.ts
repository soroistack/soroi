import type { TestRestoreCheck } from "~/features/databases/agent-protocol";
import { describe, expect, it } from "vitest";
import {
  judgeTestRestore,
  pickTargetTime,
  workerTypeFor,
} from "~/features/databases/server/test-restore";

function check(overrides: Partial<TestRestoreCheck> = {}): TestRestoreCheck {
  return {
    name: "point-in-time",
    target: { type: "time", time: "2026-10-28T10:00:00.000Z" },
    ok: true,
    error: null,
    restoredBackup: "20261028-010000F",
    amcheckOk: true,
    amcheckOutput: "",
    sentinel: {
      rows: 10,
      maxSeq: 10,
      maxWrittenAt: "2026-10-28T09:57:00.000Z",
      gapless: true,
      checksumsOk: true,
    },
    tableCounts: [],
    durationMs: 1000,
    ...overrides,
  };
}

const base = {
  error: null,
  targetTime: new Date("2026-10-28T10:00:00Z"),
  expectedMinSentinelSeq: null,
};

describe("judgeTestRestore", () => {
  it("passes when integrity holds and the restore landed just before its target", () => {
    expect(judgeTestRestore({ ...base, checks: [check()] })).toEqual({
      passed: true,
      reason: null,
    });
  });

  it("fails on agent errors, missing checks and failed integrity", () => {
    expect(
      judgeTestRestore({ ...base, checks: null, error: "worker died" }).passed,
    ).toBe(false);
    expect(judgeTestRestore({ ...base, checks: [] }).passed).toBe(false);
    expect(
      judgeTestRestore({
        ...base,
        checks: [check({ ok: false, error: "pg_amcheck found corruption." })],
      }).reason,
    ).toContain("corruption");
  });

  it("fails when the restore overshot or fell short of the target time", () => {
    const after = check({
      sentinel: {
        rows: 11,
        maxSeq: 11,
        maxWrittenAt: "2026-10-28T10:01:00.000Z",
        gapless: true,
        checksumsOk: true,
      },
    });
    expect(judgeTestRestore({ ...base, checks: [after] }).reason).toContain(
      "past its target",
    );
    const short = check({
      sentinel: {
        rows: 5,
        maxSeq: 5,
        maxWrittenAt: "2026-10-28T09:00:00.000Z",
        gapless: true,
        checksumsOk: true,
      },
    });
    expect(judgeTestRestore({ ...base, checks: [short] }).reason).toContain(
      "short",
    );
  });

  it("fails when the latest restore misses recent sentinels", () => {
    const latest = check({ name: "latest", target: { type: "latest" } });
    expect(
      judgeTestRestore({ ...base, checks: [latest], expectedMinSentinelSeq: 9 })
        .passed,
    ).toBe(true);
    expect(
      judgeTestRestore({
        ...base,
        checks: [latest],
        expectedMinSentinelSeq: 20,
      }).reason,
    ).toContain("misses recent writes");
  });
});

describe("test restore planning", () => {
  it("picks a target inside the window, away from its newest edge", () => {
    const window = {
      earliest: "2026-10-20T00:00:00.000Z",
      latest: "2026-10-28T00:00:00.000Z",
    };
    expect(pickTargetTime(window, () => 0)).toBe(window.earliest);
    const late = Date.parse(pickTargetTime(window, () => 0.999_999) ?? "");
    expect(late).toBeLessThanOrEqual(Date.parse("2026-10-27T23:50:00.000Z"));
    expect(
      pickTargetTime({ earliest: window.latest, latest: window.latest }),
    ).toBeNull();
  });

  it("sizes the worker's disk for two copies", () => {
    expect(workerTypeFor(1024 ** 3)?.name).toBe("cx23");
    expect(workerTypeFor(20 * 1024 ** 3)?.name).toBe("cx33");
    expect(workerTypeFor(500 * 1024 ** 3)).toBeNull();
  });
});
