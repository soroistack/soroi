import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, expect, test } from "vitest";
import { run } from "~/features/runs/server/schema";
import { board, namePlayer, submit } from "~/features/runs/server/service";
import { db, pool } from "~/platform/db";

// A run of the auto driver for the current rules. A new referee needs a new one.
const text = readFileSync("src/features/runs/server/low-tide-run.txt", "utf8");
const timeMs = Number(text.split("\n")[2]);
const withTime = (ms: number) => text.replace(`\n${timeMs}\n`, `\n${ms}\n`);

beforeEach(async () => {
  await db.delete(run);
});

afterAll(() => pool.end());

test("only a time that was driven gets on the board", async () => {
  const mari = randomUUID();
  await namePlayer(mari, "Mari");
  expect(await submit(mari, withTime(timeMs - 1))).toEqual({
    ok: false,
    error: "not-driven",
  });
  expect((await board("low-tide")).total).toBe(0);

  expect(await submit(mari, text)).toEqual({ ok: true, track: "low-tide" });
  const seen = await board("low-tide", mari);
  expect(seen.top).toEqual([{ place: 1, name: "Mari", timeMs, you: true }]);
  expect(seen.you).toEqual({ place: 1, timeMs });
});

test("a run of older rules or of a person without a name is refused", async () => {
  expect(await submit(randomUUID(), text)).toEqual({
    ok: false,
    error: "no-player",
  });
  const jaan = randomUUID();
  await namePlayer(jaan, "Jaan");
  expect(await submit(jaan, text.replace(/^tenths \d+/, "tenths 1"))).toEqual({
    ok: false,
    error: "old",
  });
});
