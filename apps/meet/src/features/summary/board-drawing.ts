import type { Shape } from "~/features/summary/board";
import rough from "roughjs";

// Turns the AI's shapes into hand-drawn SVG paths and labels.

type Point = { x: number; y: number };
type Box = Point & { type: Shape["type"]; width: number; height: number };

const ARROW_GAP = 8;
const HEAD_LENGTH = 24;
const HEAD_ANGLE = Math.PI / 9;
const LINE_HEIGHT = 1.25;
const PADDING = 24;
// The part of a shape's width that its label may use.
const LABEL_WIDTH = { rectangle: 0.9, ellipse: 0.72, diamond: 0.55 };

const LINE_LABEL = { width: 240, height: 80 };

const generator = rough.generator();

const isLine = (shape: Shape) =>
  shape.type === "arrow" || shape.type === "line";

// The wobble comes from the seed. From the id it stays the same when the AI adds shapes.
function seedOf(id: string) {
  let seed = 7;
  for (const letter of id)
    seed = (seed * 31 + letter.codePointAt(0)!) % 2_147_483_647;
  return seed;
}

const styleOf = (shape: Shape) => ({
  stroke: shape.strokeColor ?? "#1e1e1e",
  strokeWidth: 2,
  seed: seedOf(shape.id),
  // Two strokes with gaps would fill each other's gaps.
  disableMultiStroke: (shape.strokeStyle ?? "solid") !== "solid",
});

function boxOf(shape: Shape): Box {
  const { type, x, y } = shape;
  if (type !== "text")
    return {
      type,
      x,
      y,
      width: shape.width ?? 200,
      height: shape.height ?? 90,
    };
  const lines = (shape.text ?? "").split("\n");
  const size = shape.fontSize ?? 24;
  return {
    type,
    x,
    y,
    // About right for the hand-drawn font. Without a width the text never wraps.
    width:
      shape.width ?? Math.max(...lines.map((line) => line.length)) * size * 0.6,
    height: shape.height ?? lines.length * size * LINE_HEIGHT,
  };
}

const centre = (box: Box) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

// Where a line from the middle of the box towards `to` leaves the box.
function edge(box: Box, to: Point) {
  const from = centre(box);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const across = Math.abs(dx) / (box.width / 2 + ARROW_GAP);
  const down = Math.abs(dy) / (box.height / 2 + ARROW_GAP);
  const reach =
    box.type === "ellipse"
      ? Math.hypot(across, down)
      : box.type === "diamond"
        ? across + down
        : Math.max(across, down);
  // Zero when both boxes have the same middle, below one when they overlap.
  const part = reach === 0 ? 0 : Math.min(1 / reach, 1);
  return { x: from.x + dx * part, y: from.y + dy * part };
}

function pointsOf(shape: Shape, boxes: Map<string, Box>): Point[] {
  const start = shape.start ? boxes.get(shape.start) : undefined;
  const end = shape.end ? boxes.get(shape.end) : undefined;
  const points = (
    shape.points ?? [
      [0, 0],
      [shape.width ?? 200, shape.height ?? 0],
    ]
  ).map(([x, y]) => ({ x: shape.x + x, y: shape.y + y }));
  if (!start && !end) return points;
  const tail = points.at(-1)!;
  return [
    start ? edge(start, end ? centre(end) : tail) : points[0]!,
    end ? edge(end, start ? centre(start) : points[0]!) : tail,
  ];
}

const between = (from: Point, to: Point, part: number) => ({
  x: from.x + (to.x - from.x) * part,
  y: from.y + (to.y - from.y) * part,
});

// A closed outline through the corners, each one rounded.
function rounded(corners: Point[]) {
  const steps = corners.map((corner, i) => {
    const before = corners.at(i - 1)!;
    const after = corners[(i + 1) % corners.length]!;
    const near = (other: Point) => {
      const length = Math.hypot(other.x - corner.x, other.y - corner.y);
      return between(corner, other, Math.min(16 / length, 0.25));
    };
    const a = near(before);
    const b = near(after);
    return `${i === 0 ? "M" : "L"} ${a.x} ${a.y} Q ${corner.x} ${corner.y} ${b.x} ${b.y}`;
  });
  return `${steps.join(" ")} Z`;
}

function outline(shape: Shape, box: Box) {
  const { x, y, width, height } = box;
  const style = {
    ...styleOf(shape),
    fill:
      shape.backgroundColor === "transparent"
        ? undefined
        : shape.backgroundColor,
    fillStyle: "solid",
  };
  if (shape.type === "text") return [];
  const middle = centre(box);
  if (shape.type === "ellipse")
    return [generator.ellipse(middle.x, middle.y, width, height, style)];
  const corners =
    shape.type === "diamond"
      ? [
          { x: middle.x, y },
          { x: x + width, y: middle.y },
          { x: middle.x, y: y + height },
          { x, y: middle.y },
        ]
      : [
          { x, y },
          { x: x + width, y },
          { x: x + width, y: y + height },
          { x, y: y + height },
        ];
  return [generator.path(rounded(corners), style)];
}

function arrowHead(shape: Shape, points: Point[]) {
  if (shape.type !== "arrow") return [];
  const tip = points.at(-1)!;
  const from = points.at(-2)!;
  const angle = Math.atan2(from.y - tip.y, from.x - tip.x);
  const length = Math.min(
    HEAD_LENGTH,
    Math.hypot(from.x - tip.x, from.y - tip.y) / 2,
  );
  return [-HEAD_ANGLE, HEAD_ANGLE].map((turn) =>
    generator.line(
      tip.x,
      tip.y,
      tip.x + Math.cos(angle + turn) * length,
      tip.y + Math.sin(angle + turn) * length,
      styleOf(shape),
    ),
  );
}

const DASHES = { solid: undefined, dashed: "8 10", dotted: "1.5 8" };

// The place of a label in the middle of a shape or a line.
const around = (middle: Point, width: number, height: number) => ({
  x: middle.x - width / 2,
  y: middle.y - height / 2,
  width,
  height,
});

function labelOf(shape: Shape, place: Omit<Box, "type">) {
  if (!shape.text) return null;
  return {
    text: shape.text,
    x: place.x,
    y: place.y,
    width: place.width,
    height: place.height,
    wraps: shape.type !== "text" || shape.width !== undefined,
    size: shape.fontSize ?? (shape.type === "text" ? 24 : 20),
    colour: shape.strokeColor ?? "#1e1e1e",
  };
}

export function drawingOf(shapes: Shape[]) {
  const boxes = new Map(
    shapes
      .filter((shape) => !isLine(shape))
      .map((shape) => [shape.id, boxOf(shape)]),
  );
  const corners: Point[] = [...boxes.values()].flatMap((box) => [
    box,
    { x: box.x + box.width, y: box.y + box.height },
  ]);
  const items = shapes.map((shape) => {
    const common = {
      id: shape.id,
      type: shape.type,
      dash: DASHES[shape.strokeStyle ?? "solid"],
    };
    const box = boxes.get(shape.id);
    if (box)
      return {
        ...common,
        paths: outline(shape, box).flatMap((part) => generator.toPaths(part)),
        heads: [],
        label:
          box.type === "text"
            ? labelOf(shape, box)
            : labelOf(
                shape,
                around(
                  centre(box),
                  box.width * LABEL_WIDTH[box.type as keyof typeof LABEL_WIDTH],
                  box.height,
                ),
              ),
      };
    const points = pointsOf(shape, boxes);
    corners.push(...points);
    const half = Math.floor((points.length - 1) / 2);
    return {
      ...common,
      paths: generator.toPaths(
        generator.linearPath(
          points.map(({ x, y }) => [x, y]),
          styleOf(shape),
        ),
      ),
      heads: arrowHead(shape, points).flatMap((part) =>
        generator.toPaths(part),
      ),
      label: labelOf(
        shape,
        around(
          points.length % 2 === 0
            ? between(points[half]!, points[half + 1]!, 0.5)
            : points[half]!,
          LINE_LABEL.width,
          LINE_LABEL.height,
        ),
      ),
    };
  });
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = Math.min(...xs) - PADDING;
  const top = Math.min(...ys) - PADDING;
  return {
    viewBox: [
      left,
      top,
      Math.max(...xs) + PADDING - left,
      Math.max(...ys) + PADDING - top,
    ].join(" "),
    items,
  };
}

export type DrawnShape = ReturnType<typeof drawingOf>["items"][number];
