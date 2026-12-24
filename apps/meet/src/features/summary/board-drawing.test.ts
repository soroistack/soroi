import { expect, test } from "vitest";
import { drawingOf } from "~/features/summary/board-drawing";

const box = { type: "rectangle" as const, y: 0, width: 100, height: 100 };

test("an arrow runs between the edges of its shapes, with its label halfway", () => {
  const { viewBox, items } = drawingOf([
    { ...box, id: "a", x: 0, text: "Ladu" },
    { ...box, id: "b", x: 300 },
    { id: "ab", type: "arrow", x: 0, y: 0, start: "a", end: "b", text: "täna" },
  ]);
  expect(viewBox).toBe("-24 -24 448 148");
  const label = items[2]!.label!;
  expect(label.x + label.width / 2).toBe(200);
  expect(label.y + label.height / 2).toBe(50);
  expect(items[2]!.heads).toHaveLength(2);
});

test("a shape keeps its drawing when others are added", () => {
  const one = { ...box, id: "a", x: 0 };
  const [alone] = drawingOf([one]).items;
  const [, second] = drawingOf([{ ...box, id: "b", x: 300 }, one]).items;
  expect(second!.paths).toEqual(alone!.paths);
});
