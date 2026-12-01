import { describe, expect, it } from "vitest";
import { demoGenerator } from "~/features/ai/server/demo";
import { exportItems } from "~/features/export/export-item";
import { FORMATS, shapeOf } from "~/features/export/formats";
import { campaignSlug, utmLink } from "~/features/export/utm";

describe("utmLink", () => {
  it("tags the link per channel and keeps its own query", () => {
    const url = new URL(
      utmLink(
        "https://acme.example/spring?ref=1",
        "google",
        "Spring sale: 20% off",
      )!,
    );
    expect(url.searchParams.get("ref")).toBe("1");
    expect(url.searchParams.get("utm_source")).toBe("google");
    expect(url.searchParams.get("utm_medium")).toBe("display");
    expect(url.searchParams.get("utm_campaign")).toBe("spring-sale-20-off");
  });

  it("returns null for a broken link", () => {
    expect(utmLink("not a link", "instagram", "x")).toBeNull();
  });

  it("makes ASCII slugs", () => {
    expect(campaignSlug("Šokolaadi müük!")).toBe("sokolaadi-muuk");
    expect(campaignSlug("!!!")).toBe("post");
  });
});

describe("formats", () => {
  it("has a shape for each size", () => {
    expect(shapeOf(728, 90)).toBe("banner");
    expect(shapeOf(1200, 628)).toBe("wide");
    expect(shapeOf(1080, 1080)).toBe("square");
    expect(shapeOf(300, 250)).toBe("square");
    expect(shapeOf(1080, 1920)).toBe("tall");
  });

  it("names one file per size and copy, in channel folders for a zip", async () => {
    const { designs, copies } = await demoGenerator.start({
      title: "Sale",
      brand: "",
      brief: "",
      link: "",
    });
    const items = exportItems({
      slug: "sale",
      spec: designs[0]!,
      copies: copies.slice(0, 2),
      formats: FORMATS,
      folders: true,
    });
    expect(items).toHaveLength(FORMATS.length * 2);
    expect(new Set(items.map((item) => item.fileName)).size).toBe(items.length);
    expect(items[0]!.fileName).toBe(
      "instagram/sale-instagram-square-copy-1.png",
    );
    const single = exportItems({
      slug: "sale",
      spec: designs[0]!,
      copies: copies.slice(0, 1),
      formats: [FORMATS[0]!],
      folders: false,
    });
    expect(single[0]!.fileName).toBe("sale-instagram-square.png");
  });
});
