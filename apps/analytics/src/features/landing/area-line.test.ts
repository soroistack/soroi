import { expect, test } from "vitest";
import { areaLine } from "~/features/landing/area-line";

const pointsOf = (d: string) =>
  d
    .slice(1)
    .split("L")
    .map((p) => p.split(" ").map(Number));

test("areaLine runs from edge to edge and touches the top only at the peak", () => {
  const points = pointsOf(areaLine(900, 56, 300, 3));
  expect(points[0]?.[0]).toBe(0);
  expect(points.at(-1)?.[0]).toBe(900);
  expect(points.filter(([, y]) => y === 0)).toEqual([[300, 0]]);
  const xs = points.map(([x]) => x ?? 0);
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
});
