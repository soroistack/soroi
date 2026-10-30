import { describe, expect, it } from "vitest";
import { buildStorageBoxQuote } from "~/features/billing/server/quote";
import { decimalToCents } from "~/providers/hetzner/resources/pricing";

function amount(net: string) {
  return {
    net,
    gross: net,
    netCents: decimalToCents(net),
    grossCents: decimalToCents(net),
  };
}

const catalog = {
  markupBasisPoints: 2000,
  storageBoxTypes: [
    {
      name: "bx11",
      description: "BX11",
      sizeBytes: 1024 ** 4,
      snapshotLimit: 10,
      automaticSnapshotLimit: 10,
      subaccountsLimit: 100,
      deprecation: null,
      prices: [
        {
          location: "fsn1",
          hourly: amount("0.0050000000"),
          monthly: amount("3.2000000000"),
          setupFee: amount("0.0000000000"),
        },
      ],
    },
  ],
};

describe("Storage Box quotes", () => {
  it("prices the type in its location with the markup, without setup fee", () => {
    const quote = buildStorageBoxQuote(catalog, {
      type: "bx11",
      location: "fsn1",
    });
    expect(quote).toEqual({
      monthlyCents: 384,
      lines: [
        {
          kind: "storage_box",
          label: "BX11 Storage Box in Falkenstein",
          quantity: 1,
          monthlyCents: 384,
          hourlyCents: 1,
          hourlyMillicents: 600,
        },
      ],
    });
  });

  it("throws when the type is not sold in the location", () => {
    expect(() =>
      buildStorageBoxQuote(catalog, { type: "bx11", location: "nbg1" }),
    ).toThrow(/no price for Storage Box type bx11 in nbg1/);
    expect(() =>
      buildStorageBoxQuote(catalog, { type: "bx99", location: "fsn1" }),
    ).toThrow(/no price/);
  });
});
