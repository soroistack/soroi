import { describe, expect, it } from "vitest";
import { marginByKind, netOfSelling } from "~/features/billing/server/margin";
import {
  sellingCents,
  sellingMillicents,
} from "~/features/billing/server/selling-price";

const MARKUP = 2000; // 20 %
const from = new Date("2026-10-01T00:00:00Z");
const until = new Date("2026-10-11T00:00:00Z"); // 240 hours into the month

function interval(input: {
  ref: string;
  kind: "server" | "volume" | "primary_ipv4";
  hourly: number;
  monthly: number;
  net: { hourly: number; monthly: number } | null;
  startedAt?: Date;
  endedAt?: Date | null;
}) {
  return {
    resourceRef: input.ref,
    kind: input.kind,
    label: input.ref,
    quantity: 1,
    hourlyMillicents: input.hourly,
    monthlyCents: input.monthly,
    netHourlyMillicents: input.net?.hourly ?? null,
    netMonthlyCents: input.net?.monthly ?? null,
    startedAt: input.startedAt ?? from,
    endedAt: input.endedAt ?? null,
  };
}

describe("netOfSelling", () => {
  it("recovers a whole-unit net price from the rounded-up selling price", () => {
    // CX22: €0.0062 net per hour (620 millicents), €3.79 net per month.
    const hourly = sellingMillicents("0.0062", MARKUP);
    const monthly = sellingCents("3.79", MARKUP);
    expect(netOfSelling(hourly, MARKUP)).toBe(620);
    expect(netOfSelling(monthly, MARKUP)).toBe(379);
  });

  it("is the identity without a markup", () => {
    expect(netOfSelling(1234, 0)).toBe(1234);
  });
});

describe("marginByKind", () => {
  it("prices cost with the stored net price", () => {
    const server = interval({
      ref: "p:server:1",
      kind: "server",
      hourly: 744,
      monthly: 455,
      net: { hourly: 620, monthly: 379 },
    });
    // 240 h × 744 millicents = 178.56 → 179 cents. 240 h × 620 = 148.8 → 149 cents.
    expect(
      marginByKind([server], { from, until, currentMarkupBasisPoints: MARKUP }),
    ).toEqual({
      kinds: [
        {
          kind: "server",
          revenueCents: 179,
          costCents: 149,
          marginCents: 30,
          estimated: false,
        },
      ],
      revenueCents: 179,
      costCents: 149,
      marginCents: 30,
      estimated: false,
    });
  });

  it("caps revenue and cost at their monthly prices", () => {
    const server = interval({
      ref: "p:server:1",
      kind: "server",
      hourly: 744,
      monthly: 455,
      net: { hourly: 620, monthly: 379 },
    });
    // The whole month: 744 h would be 554 and 462 cents, above both caps.
    const result = marginByKind([server], {
      from,
      until: new Date("2026-11-01T00:00:00Z"),
      currentMarkupBasisPoints: MARKUP,
    });
    expect(result.kinds[0]).toMatchObject({
      revenueCents: 455,
      costCents: 379,
      marginCents: 76,
    });
  });

  it("accrues started hours below the cap", () => {
    const result = marginByKind(
      [
        interval({
          ref: "p:volume:7",
          kind: "volume",
          hourly: 10_000,
          monthly: 100_000,
          net: { hourly: 8000, monthly: 80_000 },
        }),
      ],
      { from, until, currentMarkupBasisPoints: MARKUP },
    );
    // 240 h × 10 cents = 2400 cents revenue; 240 h × 8 cents = 1920 cents cost.
    expect(result.kinds[0]).toMatchObject({
      revenueCents: 2400,
      costCents: 1920,
      marginCents: 480,
    });
  });

  it("estimates intervals without a stored net price from the current markup", () => {
    const result = marginByKind(
      [
        interval({
          ref: "p:primary_ipv4:3",
          kind: "primary_ipv4",
          hourly: 1000,
          monthly: 60,
          net: null,
        }),
        interval({
          ref: "p:server:1",
          kind: "server",
          hourly: 744,
          monthly: 455,
          net: { hourly: 620, monthly: 379 },
        }),
      ],
      { from, until, currentMarkupBasisPoints: MARKUP },
    );
    const ip = result.kinds.find((entry) => entry.kind === "primary_ipv4");
    // 240 cents capped at 60. The estimated net cap is floor(60 / 1.2) = 50 cents.
    expect(ip).toMatchObject({
      revenueCents: 60,
      costCents: 50,
      estimated: true,
    });
    expect(result.estimated).toBe(true);
    expect(result.kinds.map((entry) => entry.kind)).toEqual([
      "server",
      "primary_ipv4",
    ]);
    expect(result.marginCents).toBe(179 - 149 + (60 - 50));
  });

  it("caps a resized resource once per month on both sides", () => {
    const resizedAt = new Date("2026-10-05T00:00:00Z");
    const result = marginByKind(
      [
        interval({
          ref: "p:server:9",
          kind: "server",
          hourly: 1000,
          monthly: 500,
          net: { hourly: 800, monthly: 400 },
          endedAt: resizedAt,
        }),
        interval({
          ref: "p:server:9",
          kind: "server",
          hourly: 2000,
          monthly: 1000,
          net: { hourly: 1600, monthly: 800 },
          startedAt: resizedAt,
        }),
      ],
      { from, until, currentMarkupBasisPoints: MARKUP },
    );
    // Revenue: min(500, 96 h × 1 c = 96) + min(1000, 144 h × 2 c = 288) = 384, under the 1000 cap.
    // Cost: 96 × 0.8 = 76.8 → 77, 144 × 1.6 = 230.4 → 231, total 308.
    expect(result.kinds[0]).toMatchObject({
      revenueCents: 384,
      costCents: 308,
      marginCents: 76,
    });
  });

  it("returns zeros without usage", () => {
    expect(
      marginByKind([], { from, until, currentMarkupBasisPoints: MARKUP }),
    ).toEqual({
      kinds: [],
      revenueCents: 0,
      costCents: 0,
      marginCents: 0,
      estimated: false,
    });
  });
});
