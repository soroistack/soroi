import { describe, expect, it } from "vitest";
import {
  nearestLocation,
  pickServerType,
  pickUbuntuLts,
  setupProjectInput,
} from "~/features/projects/projects";

function type(
  name: string,
  memoryGb: number,
  cents: number,
  extra: Partial<{
    group: string;
    architecture: string;
    locked: string | null;
    availableIn: string[];
  }> = {},
) {
  return {
    name,
    group: "shared",
    architecture: "x86",
    memoryGb,
    locked: null,
    availableIn: ["fsn1", "ash"],
    prices: [
      { location: "fsn1", monthlyCents: cents },
      { location: "ash", monthlyCents: cents + 100 },
    ],
    ...extra,
  };
}

describe("project defaults", () => {
  const types = [
    type("cx23", 4, 449),
    type("cpx22", 4, 799, { group: "regular" }),
    type("cax11", 4, 399, { architecture: "arm" }),
    type("ccx13", 8, 1499, { group: "dedicated" }),
    type("cx33", 8, 749),
    type("cx43", 16, 1349),
    type("cx53", 32, 2599, { availableIn: ["ash"] }),
  ];

  it("picks the cheapest shared x86 type with enough memory", () => {
    expect(pickServerType(types, "fsn1", "small")?.name).toBe("cx23");
    expect(pickServerType(types, "fsn1", "medium")?.name).toBe("cx33");
    expect(pickServerType(types, "fsn1", "large")?.name).toBe("cx43");
    expect(pickServerType(types, "sin", "small")).toBeNull();
  });

  it("skips types that cannot be ordered in the location", () => {
    const onlyBig = [type("cx53", 32, 2599, { availableIn: ["ash"] })];
    expect(pickServerType(onlyBig, "fsn1", "large")).toBeNull();
    expect(pickServerType(onlyBig, "ash", "large")?.name).toBe("cx53");
  });

  it("picks the newest Ubuntu LTS", () => {
    const images = [
      {
        flavor: "ubuntu",
        versions: [
          { name: "ubuntu-25.04", architectures: ["x86"] },
          { name: "ubuntu-24.04", architectures: ["x86", "arm"] },
          { name: "ubuntu-22.04", architectures: ["x86"] },
        ],
      },
      {
        flavor: "debian",
        versions: [{ name: "debian-12", architectures: ["x86"] }],
      },
    ];
    expect(pickUbuntuLts(images)).toBe("ubuntu-24.04");
    expect(pickUbuntuLts([])).toBeNull();
  });

  it("maps the browser time zone to the nearest location", () => {
    expect(nearestLocation("Europe/Tallinn")).toBe("hel1");
    expect(nearestLocation("Europe/Berlin")).toBe("fsn1");
    expect(nearestLocation("America/New_York")).toBe("ash");
    expect(nearestLocation("America/Los_Angeles")).toBe("hil");
    expect(nearestLocation("Asia/Tokyo")).toBe("sin");
    expect(nearestLocation("Etc/UTC")).toBe("fsn1");
    expect(nearestLocation(undefined)).toBe("fsn1");
  });

  it("validates the simple input with defaults", () => {
    expect(setupProjectInput.parse({ name: "shop" })).toMatchObject({
      name: "shop",
      size: "small",
      location: "fsn1",
      database: "none",
    });
    expect(
      setupProjectInput.safeParse({ name: "shop", domain: "kaarel.dev" })
        .success,
    ).toBe(false);
    expect(setupProjectInput.safeParse({ name: "a".repeat(31) }).success).toBe(
      false,
    );
  });
});
