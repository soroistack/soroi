import { describe, expect, it } from "vitest";
import { findLocation, LOCATION_CODES } from "~/features/locations/locations";

describe("locations", () => {
  it("lists the six Hetzner Cloud locations", () => {
    expect(LOCATION_CODES).toEqual([
      "fsn1",
      "nbg1",
      "hel1",
      "ash",
      "hil",
      "sin",
    ]);
  });

  it("finds a location by code and returns null for unknown codes", () => {
    expect(findLocation("hel1")?.city).toBe("Helsinki");
    expect(findLocation("dal1")).toBeNull();
  });
});
