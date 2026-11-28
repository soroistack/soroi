import { describe, expect, it } from "vitest";
import {
  diffValues,
  flatten,
  nest,
  stringifyLocaleFile,
} from "~/features/sync/sync-format";

describe("sync format", () => {
  it("nests dotted keys and flattens them back", () => {
    const flat = {
      "checkout.pay": "Maksa",
      "checkout.back": "Tagasi",
      title: "Pood",
    };
    expect(nest(flat)).toEqual({
      checkout: { back: "Tagasi", pay: "Maksa" },
      title: "Pood",
    });
    expect(flatten(nest(flat)).values).toEqual(flat);
  });

  it("refuses a key that is a text and a group", () => {
    expect(() => nest({ a: "x", "a.b": "y" })).toThrow(/group/);
  });

  it("reports arrays it cannot store", () => {
    expect(flatten({ a: ["x"], b: 2, c: { d: "e" } })).toEqual({
      values: { b: "2", "c.d": "e" },
      skipped: ["a"],
    });
  });

  it("writes sorted JSON with a trailing newline", () => {
    expect(stringifyLocaleFile({ b: "2", a: "1" }, "flat")).toBe(
      '{\n  "a": "1",\n  "b": "2"\n}\n',
    );
  });

  it("diffs a local file against the app", () => {
    expect(
      diffValues({ a: "1", b: "2", old: "x" }, { a: "1", b: "3", new: "y" }),
    ).toEqual({
      added: ["new"],
      removed: ["old"],
      changed: ["b"],
    });
  });
});
