import { describe, expect, it } from "vitest";
import {
  cursorAfter,
  record,
  redo,
  startHistory,
  undo,
} from "~/features/doc/history";

describe("undo history", () => {
  it("takes back a burst of typing in one step and brings it back", () => {
    let history = startHistory("");
    history = record(history, "m", 1000);
    history = record(history, "milk", 1200);
    history = record(history, "milk, eggs", 5000);
    history = undo(history);
    expect(history.now).toBe("milk");
    history = undo(history);
    expect(history.now).toBe("");
    expect(undo(history)).toBe(history);
    expect(redo(redo(history)).now).toBe("milk, eggs");
  });

  it("drops the redo steps after a new edit", () => {
    let history = record(startHistory("a"), "ab", 1000);
    history = record(undo(history), "ac", 1100);
    expect(history.future).toEqual([]);
    expect(undo(history).now).toBe("a");
  });

  it("puts the cursor after the changed text", () => {
    expect(cursorAfter("milk, tea", "milk, bread, tea")).toBe(13);
    expect(cursorAfter("milk, bread, tea", "milk, tea")).toBe(6);
  });
});
