import { describe, expect, it } from "vitest";
import { findByRef, priorityNames, priorityValue } from "~/features/mcp/mcp";

const teams = [
  { id: "t1", name: "Web", key: "WEB" },
  { id: "t2", name: "Mobile app", key: "MOB" },
];

describe("findByRef", () => {
  it("finds by id, key or name, ignoring case", () => {
    expect(findByRef(teams, "t2")?.key).toBe("MOB");
    expect(findByRef(teams, "web", (t) => t.key)?.id).toBe("t1");
    expect(findByRef(teams, "  mobile APP ")?.id).toBe("t2");
  });

  it("finds nothing for an unknown or empty ref", () => {
    expect(findByRef(teams, "Ops")).toBeUndefined();
    expect(findByRef(teams, " ")).toBeUndefined();
  });
});

describe("priorities", () => {
  it("maps names to the stored values and back", () => {
    expect(priorityValue("none")).toBe(0);
    expect(priorityValue("low")).toBe(4);
    expect(priorityNames[priorityValue("high")]).toBe("high");
  });
});
