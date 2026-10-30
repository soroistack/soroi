import { describe, expect, it } from "vitest";
import {
  diskNameFor,
  fileStorageLocation,
  fileStoragePresets,
} from "~/features/storage/storage-presets";

const TIB = 1024 ** 4;

function type(name: string, tib: number, locations = ["fsn1", "hel1"]) {
  return {
    name,
    sizeBytes: tib * TIB,
    deprecated: false,
    prices: locations.map((location) => ({
      location,
      monthlyCents: tib * 100,
    })),
  };
}

const types = [
  type("bx11", 1),
  type("bx21", 5),
  type("bx31", 10),
  type("bx41", 20),
];

describe("fileStoragePresets", () => {
  it("maps 1, 5 and 10 TB to the matching types", () => {
    expect(
      fileStoragePresets(types).map((preset) => [
        preset.terabytes,
        preset.type.name,
      ]),
    ).toEqual([
      [1, "bx11"],
      [5, "bx21"],
      [10, "bx31"],
    ]);
  });

  it("skips deprecated types and sizes nobody sells", () => {
    const presets = fileStoragePresets([
      { ...type("bx11", 1), deprecated: true },
      type("bx21", 5),
    ]);
    expect(presets.map((preset) => preset.terabytes)).toEqual([5]);
  });
});

describe("fileStorageLocation", () => {
  const presets = fileStoragePresets(types);

  it("prefers a location where the servers run", () => {
    expect(fileStorageLocation(presets, ["nbg1", "hel1"])).toBe("hel1");
  });

  it("falls back to the first location that sells every size", () => {
    expect(fileStorageLocation(presets, ["ash"])).toBe("fsn1");
  });

  it("is null without presets", () => {
    expect(fileStorageLocation([], ["fsn1"])).toBe(null);
  });
});

describe("diskNameFor", () => {
  it("names the disk after its server and counts up when taken", () => {
    expect(diskNameFor("web-1", [])).toBe("web-1-disk");
    expect(diskNameFor("web-1", ["web-1-disk"])).toBe("web-1-disk-2");
    expect(diskNameFor(null, [])).toBe("data-disk");
  });

  it("stays within the name limit", () => {
    expect(diskNameFor("a".repeat(60), []).length).toBeLessThanOrEqual(55);
  });
});
