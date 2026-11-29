import { describe, expect, it } from "vitest";
import { linkCandidates } from "~/features/pages/link-candidates";

const pages = [
  { id: "a", title: "Trip to Tartu" },
  { id: "b", title: "Tartu packing list" },
  { id: "c", title: "Recipes" },
];

describe("linkCandidates", () => {
  it("leaves out the page being edited", () => {
    expect(linkCandidates(pages, "", "c").map((row) => row.kind)).toEqual([
      "page",
      "page",
    ]);
  });

  it("offers to create a page when no title matches exactly", () => {
    expect(linkCandidates(pages, "tartu", "c")).toEqual([
      { kind: "page", id: "a", title: "Trip to Tartu" },
      { kind: "page", id: "b", title: "Tartu packing list" },
      { kind: "create", title: "tartu" },
    ]);
  });

  it("does not offer create for an exact title", () => {
    expect(linkCandidates(pages, "recipes", "a")).toEqual([
      { kind: "page", id: "c", title: "Recipes" },
    ]);
  });
});
