import { describe, expect, it } from "vitest";
import { parseBusFeed } from "~/features/traffic/server/tallinn-buses";
import { speedFromText } from "~/features/traffic/server/tarktee";

describe("open feeds", () => {
  it("reads a speed limit from Tark Tee free text", () => {
    expect(speedFromText("Põrguvälja viaduktil kiirus piiratud 50 km/h.")).toBe(
      50,
    );
    expect(speedFromText("Teetööd")).toBeNull();
  });

  it("reads buses and trams", () => {
    const feed = [
      "2,4,24707450,59451500,,139,98,Z,29,Suur-Paala",
      "3,T6,24791720,59428170,,123,103,Z,159,Suur-Paala",
      "bad",
    ].join("\n");
    expect(parseBusFeed(feed)).toEqual([
      {
        id: "bus:98",
        kind: "bus",
        line: "4",
        position: [24.70745, 59.4515],
        headingDegrees: 139,
      },
      {
        id: "tram:103",
        kind: "tram",
        line: "T6",
        position: [24.79172, 59.42817],
        headingDegrees: 123,
      },
    ]);
  });
});
