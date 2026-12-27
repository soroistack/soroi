import type {
  EditPlan,
  FieldValue,
  Markup,
  Point,
  Rect,
} from "~/features/editing/edit-plan";
import type { Tool } from "~/features/editor/editor-context";
import {
  BASE,
  emptyPlan,
  HIGHLIGHT_COLORS,
  INK_COLORS,
  pageKey,
} from "~/features/editing/edit-plan";

export interface HeroScene {
  tool: Tool;
  // The part of the page that a phone shows from close by.
  look: "fields" | "text" | "choice" | "all";
  plan: EditPlan;
  menu: boolean;
  saved: boolean;
}

const page = pageKey(BASE, 0);

// "a raincoat and shoes that can get wet" in trip.webp.
const RAINCOAT: Rect[] = [
  [188.7, 294.5, 66.2, 12.8],
  [36, 279, 107.6, 12.8],
];

// The ring that Mari draws around "Cake" in trip.webp.
const RING: Point[] = Array.from({ length: 65 }, (_, step) => {
  const turn = 2.2 - step * 0.107;
  const wide = 1 + step * 0.0018;
  return [512 + Math.cos(turn) * 31 * wide, 123 + Math.sin(turn) * 15 * wide];
});

function highlight(length: number): Markup {
  const rects: Rect[] = [];
  let left = length;
  for (const [x, y, width, height] of RAINCOAT) {
    if (left > 0) rects.push([x, y, Math.min(width, left), height]);
    left -= width;
  }
  return {
    id: "raincoat",
    kind: "highlight",
    page,
    rects,
    color: HIGHLIGHT_COLORS[0]!,
  };
}

function ring(count: number): Markup {
  return {
    id: "cake",
    kind: "ink",
    page,
    points: RING.slice(0, count),
    color: INK_COLORS[1]!,
    width: 2,
  };
}

function buildFrames() {
  let scene: HeroScene = {
    tool: "select",
    look: "fields",
    plan: emptyPlan(1),
    menu: false,
    saved: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function fill(name: string, value: FieldValue, ms: number) {
    const { plan } = scene;
    show({ plan: { ...plan, fields: { ...plan.fields, [name]: value } } }, ms);
  }
  function type(name: string, text: string) {
    for (let end = 1; end < text.length; end++)
      fill(name, text.slice(0, end), end % 4 === 0 ? 120 : 75);
    fill(name, text, 420);
  }

  show({}, 1100);
  type("Child", "Kaisa Tamm");
  type("Class", "4b");
  type("Allergies", "none");
  type("Parent", "Mari Tamm");
  fill("Can swim", true, 700);

  show({ look: "text" }, 500);
  show({ tool: "highlight" }, 450);
  const whole = RAINCOAT.reduce((sum, rect) => sum + rect[2], 0);
  for (let step = 1; step <= 14; step++)
    show(
      {
        plan: { ...scene.plan, markups: [highlight((whole * step) / 14)] },
      },
      42,
    );
  show({}, 550);

  show({ look: "choice" }, 500);
  show({ tool: "ink" }, 450);
  const marked = scene.plan.markups;
  for (let count = 5; count <= RING.length; count += 3)
    show({ plan: { ...scene.plan, markups: [...marked, ring(count)] } }, 34);
  show({}, 700);

  show({ look: "all", tool: "select" }, 600);
  show({ menu: true }, 900);
  show({ menu: false, saved: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
