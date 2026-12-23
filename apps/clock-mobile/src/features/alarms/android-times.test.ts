/// <reference types="node" />
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Weekday } from "~/features/alarms/alarm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nextRing } from "~/features/alarms/alarm";

// Runs the time rules of the Android alarm module (AlarmTimes.java) with the JDK on this computer.
const android = fileURLToPath(
  new URL("../../../modules/soroi-alarm/android/src", import.meta.url),
);
const jdk = spawnSync("javac", ["-version"]).status === 0;

type Ask = {
  time: [number, number];
  days?: Weekday[];
  /** The day the alarm was set for before, as yyyymmdd. */
  planned?: number;
  now: Date;
  zone?: string;
};

describe.skipIf(!jdk)("AlarmTimes on Android", () => {
  const out = mkdtempSync(join(tmpdir(), "alarm-times-"));
  const { TZ } = process.env;

  beforeAll(() => {
    process.env.TZ = "Europe/Tallinn";
    execFileSync("javac", [
      "-d",
      out,
      join(android, "main/java/dev/soroi/alarm/AlarmTimes.java"),
      join(android, "test/java/dev/soroi/alarm/AlarmTimesMain.java"),
    ]);
  });
  afterAll(() => {
    if (TZ === undefined) delete process.env.TZ;
    else process.env.TZ = TZ;
    rmSync(out, { recursive: true });
  });

  function ring(asks: Ask[]) {
    const input = asks
      .map(({ time, days = [], planned = 0, now, zone }) =>
        [
          zone ?? "Europe/Tallinn",
          ...time,
          days.join(",") || "0",
          planned,
          now.getTime(),
        ].join(" "),
      )
      .join("\n");
    return execFileSync(
      "java",
      ["-cp", out, "dev.soroi.alarm.AlarmTimesMain"],
      {
        input,
        encoding: "utf8",
      },
    )
      .trim()
      .split("\n")
      .map((line) => new Date(Number(line)));
  }

  it("rings when the app says, on every hour around both clock changes", () => {
    const asks: Ask[] = [];
    // Summer time starts on 28 March 2027 at 03:00 and ends on 31 October 2027 at 04:00.
    for (const [month, day] of [
      [2, 26],
      [9, 29],
    ] as const)
      for (let h = 0; h < 5 * 24; h++)
        for (const days of [[], [1, 7], [1, 2, 3, 4, 5, 6, 7]] as Weekday[][])
          for (const time of [
            [3, 30],
            [7, 0],
          ] as [number, number][])
            asks.push({
              time,
              days,
              now: new Date(
                new Date(2027, month, day).getTime() + h * 3_600_000,
              ),
            });
    const app = asks.map(({ time: [hour, minute], days = [], now }) =>
      nextRing({ hour, minute, days }, now),
    );
    expect(ring(asks)).toEqual(app);
  });

  it("rings an alarm that a restart or a clock change jumped over", () => {
    const at = (h: number, m: number) => new Date(2026, 11, 24, h, m);
    const seven = { time: [7, 0] as [number, number], planned: 20261224 };
    expect(
      ring([
        { ...seven, now: at(7, 2) },
        { ...seven, days: [4], now: at(7, 59) },
        // Too late: the next one.
        { ...seven, now: at(9, 0) },
        // It rang already and is set for tomorrow.
        { ...seven, planned: 20261225, now: at(7, 2) },
      ]),
    ).toEqual([
      at(7, 2),
      at(7, 59),
      new Date(2026, 11, 25, 7, 0),
      new Date(2026, 11, 25, 7, 0),
    ]);
  });

  it("rings when a new time zone jumped over the alarm", () => {
    // 06:30 in Stockholm is 07:30 in Tallinn, where the ship arrives.
    const now = new Date("2026-12-24T06:30:00+01:00");
    const [ringAt] = ring([{ time: [7, 0], planned: 20261224, now }]);
    expect(ringAt).toEqual(now);
  });
});
