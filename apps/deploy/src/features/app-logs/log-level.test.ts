import { describe, expect, it } from "vitest";
import { detectLevel, levelsFor } from "~/features/app-logs/log-level";

describe("detectLevel", () => {
  it.each([
    ['{"level":50,"time":1,"msg":"boom"}', "error"],
    ['{"level":40,"msg":"slow"}', "warn"],
    ['{"level":30,"msg":"listening"}', "info"],
    ['{"level":"ERROR","message":"x"}', "error"],
    ['{"severity":"WARNING","message":"x"}', "warn"],
    ['{"levelname":"CRITICAL","msg":"x"}', "error"],
    ['{"msg":"no level"}', null],
    ['time=2026-11-23T10:00:00Z level=error msg="db down"', "error"],
    ["level=warn msg=retry", "warn"],
    ['ERROR: relation "users" does not exist', "error"],
    ["[warn] cache miss", "warn"],
    ["2026-11-23 12:00:01 WARN pool is full", "warn"],
    ["2026-11-23 12:00:01,123 - app - INFO - started", null],
    ["INFO  Server listening on :3000", "info"],
    ["\u001b[31merror\u001b[39m: failed to connect", "error"],
    ["    at Object.<anonymous> (/app/index.js:3:9)", "error"],
    ["TypeError: Cannot read properties of undefined (reading 'id')", "error"],
    ["Traceback (most recent call last):", "error"],
    ['  File "/app/main.py", line 10, in <module>', "error"],
    ["panic: runtime error: index out of range [3] with length 3", "error"],
    ["goroutine 1 [running]:", "error"],
    ["PHP Fatal error:  Uncaught Exception: nope", "error"],
    ["asyncpg.exceptions.TooManyConnectionsError: too many clients", "error"],
    ["java.lang.NullPointerException", "error"],
    ["GET /error 200 12ms", null],
    ["Saved 3 errors to the report", null],
    ["Fixed the error in the form", null],
    ["[main] 12:00:01 ERROR job failed", "error"],
    ["2026-11-23T10:00:00.123Z ERROR job failed", "error"],
    ["- INFO - started", "info"],
    ["Listening on http://0.0.0.0:3000", null],
    ["", null],
  ])("%s → %s", (line, level) => {
    expect(detectLevel(line)).toBe(level);
  });
});

describe("levelsFor", () => {
  it("maps filters to the levels they show", () => {
    expect(levelsFor("all")).toBeNull();
    expect(levelsFor("warn")).toEqual(["error", "warn"]);
    expect(levelsFor("error")).toEqual(["error"]);
  });
});
