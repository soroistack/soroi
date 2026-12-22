import { describe, expect, test } from "vitest";
import {
  freeTone,
  moveStateOrder,
  newLabelName,
  orderStates,
  teamKeyFromName,
  teamKeySchema,
  toneNames,
} from "~/features/workspaces/workspaces";

describe("teamKeyFromName", () => {
  test("takes three letters of one word", () => {
    expect(teamKeyFromName("Webshop")).toBe("WEB");
  });

  test("takes initials of several words", () => {
    expect(teamKeyFromName("Acme platform team")).toBe("APT");
  });

  test("drops accents and symbols", () => {
    expect(teamKeyFromName("Ärimees & co")).toBe("AC");
  });

  test("never returns an empty key", () => {
    expect(teamKeyFromName("!!!")).toBe("KB");
    expect(teamKeyFromName("")).toBe("KB");
  });

  test("caps the key at five letters", () => {
    expect(teamKeyFromName("a b c d e f g")).toBe("ABCDE");
  });
});

describe("teamKeySchema", () => {
  test("upper-cases a valid key", () => {
    expect(teamKeySchema.parse(" web ")).toBe("WEB");
  });

  test("refuses keys that start with a digit or are too long", () => {
    expect(teamKeySchema.safeParse("1AB").success).toBe(false);
    expect(teamKeySchema.safeParse("ABCDEF").success).toBe(false);
    expect(teamKeySchema.safeParse("A-B").success).toBe(false);
  });
});

const sample = [
  { id: "done", kind: "completed" as const, position: 0 },
  { id: "review", kind: "started" as const, position: 3 },
  { id: "todo", kind: "unstarted" as const, position: 5 },
  { id: "progress", kind: "started" as const, position: 1 },
];

describe("orderStates", () => {
  test("groups by kind, then position", () => {
    expect(orderStates(sample).map((s) => s.id)).toEqual([
      "todo",
      "progress",
      "review",
      "done",
    ]);
  });
});

describe("moveStateOrder", () => {
  test("swaps with the neighbour of the same kind", () => {
    expect(moveStateOrder(sample, "review", "up")).toEqual([
      "todo",
      "review",
      "progress",
      "done",
    ]);
  });

  test("never leaves its kind", () => {
    expect(moveStateOrder(sample, "progress", "up")).toEqual([
      "todo",
      "progress",
      "review",
      "done",
    ]);
  });
});

describe("newLabelName", () => {
  const labels = [{ name: "Bug" }, { name: "Needs design" }];

  test("offers a trimmed name that no label has", () => {
    expect(newLabelName(" Bugfix ", labels)).toBe("Bugfix");
  });

  test("offers nothing for an existing name or an empty search", () => {
    expect(newLabelName("bug ", labels)).toBeNull();
    expect(newLabelName("NEEDS DESIGN", labels)).toBeNull();
    expect(newLabelName("  ", labels)).toBeNull();
  });
});

describe("freeTone", () => {
  test("takes an unused tone, and gray when all are used", () => {
    expect(freeTone([{ tone: "gray" }, { tone: "sky" }])).toBe("banana");
    expect(freeTone(toneNames.map((tone) => ({ tone })))).toBe("gray");
  });
});
