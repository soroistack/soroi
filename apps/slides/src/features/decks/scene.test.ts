import type { SceneElement } from "~/features/decks/scene";
import { describe, expect, it } from "vitest";
import {
  mergeElements,
  nextSlidePosition,
  sceneText,
  slideElements,
  slideOrder,
} from "~/features/decks/scene";

const el = (id: string, extra: Partial<SceneElement> = {}): SceneElement => ({
  id,
  type: "rectangle",
  x: 0,
  y: 0,
  seed: 1,
  version: 1,
  versionNonce: 5,
  index: "a0",
  ...extra,
});

describe("mergeElements", () => {
  it("keeps the higher version of each element and sorts by index", () => {
    const merged = mergeElements(
      [el("a", { version: 3, index: "a1" }), el("b", { index: "a0" })],
      [
        el("a", { version: 2, x: 9 }),
        el("b", { version: 2, x: 7 }),
        el("c", { index: "a2" }),
      ],
    );
    expect(merged.map((item) => [item.id, item.x])).toEqual([
      ["b", 7],
      ["a", 0],
      ["c", 0],
    ]);
  });

  it("breaks a version tie with the lower nonce, like Excalidraw", () => {
    const merged = mergeElements(
      [el("a", { versionNonce: 9 })],
      [el("a", { versionNonce: 3, x: 1 })],
    );
    expect(merged[0]!.x).toBe(1);
  });

  it("lets a full element replace an agent's skeleton of the same version", () => {
    const skeleton = el("a", { seed: undefined, version: 2 });
    expect(
      mergeElements([skeleton], [el("a", { version: 2, x: 4 })])[0]!.x,
    ).toBe(4);
    expect(
      mergeElements([skeleton], [el("a", { version: 1, x: 4 })])[0]!.x,
    ).toBe(0);
  });

  it("drops deleted elements after a week", () => {
    const now = Date.now();
    const old = el("a", { isDeleted: true, updated: now - 8 * 864e5 });
    const recent = el("b", { isDeleted: true, updated: now - 864e5 });
    expect(
      mergeElements([old, recent], [], now).map((item) => item.id),
    ).toEqual(["b"]);
  });
});

describe("slides", () => {
  const scene = [
    el("f2", { type: "frame", x: 3000, name: "Second" }),
    el("f1", { type: "frame", x: 0, name: "First" }),
    el("box", { frameId: "f1" }),
    el("label", { type: "text", containerId: "box", text: "Hi" }),
    el("gone", { frameId: "f1", isDeleted: true, text: "old" }),
  ];

  it("orders frames by the saved order, then by place", () => {
    expect(slideOrder(scene, ["f2"])).toEqual(["f2", "f1"]);
    expect(slideOrder(scene, [])).toEqual(["f1", "f2"]);
  });

  it("finds a slide's elements and their labels", () => {
    expect(slideElements(scene, "f1").map((item) => item.id)).toEqual([
      "box",
      "label",
    ]);
  });

  it("puts a new slide right of the last one", () => {
    expect(nextSlidePosition(scene)).toEqual({ x: 3000 + 1920 + 240, y: 0 });
    expect(nextSlidePosition([])).toEqual({ x: 0, y: 0 });
  });

  it("indexes slide names and live text only", () => {
    expect(sceneText(scene)).toBe("Second\nFirst\nHi");
  });
});
