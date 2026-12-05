import { describe, expect, it } from "vitest";
import { nextQuarterHour } from "~/features/map/map-url";
import {
  parkingDetails,
  parkingTitle,
  walkMinutes,
} from "~/features/parking/parking-lot";

describe("trip time", () => {
  it("starts a picked time at the next quarter hour", () => {
    expect(nextQuarterHour(new Date(2026, 11, 5, 8, 7))).toBe(
      "2026-12-05T08:15",
    );
    expect(nextQuarterHour(new Date(2026, 11, 5, 8, 15))).toBe(
      "2026-12-05T08:30",
    );
    expect(nextQuarterHour(new Date(2026, 11, 31, 23, 50))).toBe(
      "2027-01-01T00:00",
    );
  });
});

describe("parking text", () => {
  it("describes a lot and the walk from it", () => {
    const lot = {
      id: "w1",
      name: "",
      kind: "multi-storey",
      fee: "yes" as const,
      capacity: 120,
      customersOnly: true,
      position: [24.7, 59.4] as [number, number],
      distance: 300,
    };
    expect(parkingTitle(lot)).toBe("Parking garage");
    expect(parkingDetails(lot)).toBe("paid · 120 spaces · customers only");
    expect(parkingDetails({ ...lot, name: "Viru" })).toBe(
      "Parking garage · paid · 120 spaces · customers only",
    );
    expect(walkMinutes(300)).toBe(5);
    expect(walkMinutes(10)).toBe(1);
  });
});
