import type { PricedInterval } from "~/features/billing/server/accrual";
import { describe, expect, it } from "vitest";
import {
  accrueMonth,
  monthKey,
  monthToDateOf,
  projectedMonthOf,
  segmentCents,
  startOfPreviousMonthUtc,
} from "~/features/billing/server/accrual";

const HOUR = 60 * 60 * 1000;
const at = (iso: string) => new Date(iso);

function server(overrides: Partial<PricedInterval> = {}): PricedInterval {
  return {
    resourceRef: "p:server:1",
    kind: "server",
    label: "CX23 server in Falkenstein",
    quantity: 1,
    // 0.744 cents an hour, 5.39 a month.
    hourlyMillicents: 744,
    monthlyCents: 539,
    startedAt: at("2026-10-10T10:00:00Z"),
    endedAt: null,
    ...overrides,
  };
}

describe("accrual", () => {
  it("bills every started hour and rounds the total up to the cent", () => {
    const interval = server({ endedAt: at("2026-10-10T12:30:00Z") });
    // 3 started hours * 744 = 2232 millicents -> 3 cents.
    expect(
      segmentCents(interval, at("2026-10-01T00:00:00Z"), at("2026-11-01")),
    ).toBe(3);
  });

  it("caps hourly accrual at the monthly price", () => {
    const interval = server({ startedAt: at("2026-10-01T00:00:00Z") });
    // 31 days * 24 h * 744 = 553 cents, capped at 539.
    expect(
      segmentCents(interval, at("2026-10-01T00:00:00Z"), at("2026-11-01")),
    ).toBe(539);
    // After 10 days it is still below the cap: 240 h * 744 = 178.56 -> 179.
    expect(
      segmentCents(
        interval,
        at("2026-10-01T00:00:00Z"),
        at("2026-10-11T00:00:00Z"),
      ),
    ).toBe(179);
  });

  it("splits intervals at month boundaries and caps each month on its own", () => {
    const interval = server({
      startedAt: at("2026-09-15T00:00:00Z"),
      endedAt: at("2026-11-02T00:00:00Z"),
    });
    const september = accrueMonth(
      [interval],
      at("2026-09-01T00:00:00Z"),
      at("2026-10-01T00:00:00Z"),
    );
    const october = accrueMonth(
      [interval],
      at("2026-10-01T00:00:00Z"),
      at("2026-11-01T00:00:00Z"),
    );
    const november = accrueMonth(
      [interval],
      at("2026-11-01T00:00:00Z"),
      at("2026-12-01T00:00:00Z"),
    );
    // 16 days * 24 h * 744 = 285.7 -> 286.
    expect(september.totalCents).toBe(286);
    expect(october.totalCents).toBe(539);
    // 24 h * 744 = 17.856 -> 18.
    expect(november.totalCents).toBe(18);
    expect(november.lines[0]?.running).toBe(false);
  });

  it("caps a resized resource at its highest monthly price for the month", () => {
    const small = server({
      startedAt: at("2026-10-01T00:00:00Z"),
      endedAt: at("2026-10-20T00:00:00Z"),
    });
    const large = server({
      hourlyMillicents: 1500,
      monthlyCents: 1000,
      startedAt: at("2026-10-20T00:00:00Z"),
    });
    const month = accrueMonth(
      [large, small],
      at("2026-10-01T00:00:00Z"),
      at("2026-11-01T00:00:00Z"),
    );
    // 19 days small = 339.3 -> 340, 12 days large = 432. Sum 772, under the 1000 cap.
    expect(month.lines).toHaveLength(1);
    expect(month.totalCents).toBe(772);
    expect(month.lines[0]).toMatchObject({ monthlyCents: 1000, running: true });
  });

  it("sums month-to-date and projects running resources to the end of the month", () => {
    const now = at("2026-10-29T12:00:00Z");
    const intervals = [
      server(),
      server({
        resourceRef: "p:primary_ipv4:7",
        kind: "primary_ipv4",
        label: "Primary IPv4",
        hourlyMillicents: 84,
        monthlyCents: 60,
        startedAt: at("2026-10-01T00:00:00Z"),
        endedAt: at("2026-10-02T00:00:00Z"),
      }),
      // Started before the month and still running.
      server({
        resourceRef: "p:volume:3",
        kind: "volume",
        label: "40 GB volume",
        quantity: 40,
        hourlyMillicents: 377,
        monthlyCents: 275,
        startedAt: at("2026-08-01T00:00:00Z"),
      }),
      // Ended last month: not part of October.
      server({
        resourceRef: "p:server:old",
        startedAt: at("2026-08-01T00:00:00Z"),
        endedAt: at("2026-09-30T00:00:00Z"),
      }),
    ];
    const mtd = monthToDateOf(intervals, now);
    // Volume: 684 h * 377 = 257.9 -> 258. IPv4: 24 h * 84 = 2.016 -> 3. Server: 458 h * 744 = 340.8 -> 341.
    expect(mtd.lines.map((line) => [line.resourceRef, line.cents])).toEqual([
      ["p:volume:3", 258],
      ["p:primary_ipv4:7", 3],
      ["p:server:1", 341],
    ]);
    expect(mtd.totalCents).toBe(602);

    const projected = projectedMonthOf(intervals, now);
    // Server to month end: 518 h * 744 = 385.4 -> 386. Volume: full month, capped at 275.
    expect(projected.totalCents).toBe(386 + 3 + 275);
  });

  it("names months in UTC", () => {
    expect(monthKey(at("2026-10-31T23:59:59Z"))).toBe("2026-10");
    expect(startOfPreviousMonthUtc(at("2026-01-15T00:00:00Z"))).toEqual(
      at("2025-12-01T00:00:00Z"),
    );
  });

  it("refuses to accrue past the end of the month", () => {
    expect(() =>
      accrueMonth([server()], at("2026-10-01"), at("2026-11-02")),
    ).toThrow();
  });

  it("counts a partial hour as a started hour", () => {
    const interval = server({
      startedAt: at("2026-10-10T10:00:00Z"),
      endedAt: new Date(at("2026-10-10T10:00:00Z").getTime() + HOUR / 60),
    });
    expect(
      segmentCents(interval, at("2026-10-01"), at("2026-11-01T00:00:00Z")),
    ).toBe(1);
  });
});
