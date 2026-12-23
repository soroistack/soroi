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
  look: "fields" | "text" | "signature" | "all";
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

// The pen strokes of Mari's signature.
const SIGNATURE: Point[][] = [
  [
    [330, 98],
    [330.8, 101.1],
    [331.6, 104.2],
    [332.4, 107.3],
    [333.3, 110.4],
    [334.2, 113.5],
    [335.1, 116.6],
    [336.1, 119.6],
    [337.3, 122.6],
    [338.6, 125.6],
    [340.2, 128.3],
    [342.5, 129.5],
    [343.3, 126.4],
    [343.7, 123.2],
    [344, 120],
    [344.2, 116.8],
    [344.5, 113.6],
    [344.8, 110.4],
    [345.2, 107.2],
    [345.6, 104.1],
    [346.4, 103.1],
    [347.4, 106.1],
    [348.5, 109.1],
    [349.7, 112.1],
    [350.9, 115.1],
    [352.3, 118],
    [353.7, 120.9],
    [355.3, 123.7],
    [357, 126.3],
    [359.1, 128.8],
    [361.7, 129.4],
    [362.3, 126.3],
    [362.5, 123.1],
    [362.5, 119.9],
    [362.5, 116.7],
    [362.5, 113.5],
    [362.6, 110.3],
    [362.9, 107.1],
    [363.3, 103.9],
    [364.1, 100.8],
    [366.8, 99.7],
    [369.5, 101.3],
    [371.7, 103.6],
    [373.7, 106.2],
    [375.9, 108.5],
    [378.6, 110.3],
    [381.6, 111.2],
    [383.6, 110.1],
    [380.4, 110.3],
    [377.5, 109],
    [375.4, 106.6],
    [374.6, 103.5],
    [375.4, 100.5],
    [378.4, 100.1],
    [381, 102],
    [382.9, 104.6],
    [384.3, 107.4],
    [384.9, 109.4],
    [384.5, 106.3],
    [384.5, 103],
    [385.8, 100.2],
    [388.7, 100.6],
    [390.7, 103.1],
    [392.2, 106],
    [393.5, 108.9],
    [396, 110.2],
    [399, 109.3],
    [400.5, 107.9],
    [399.8, 104.8],
    [400, 101.6],
    [402.4, 99.9],
    [404.9, 101.8],
    [406.7, 104.5],
    [408, 107.4],
    [408.9, 109.6],
    [408.5, 106.4],
    [408.5, 103.2],
    [409.8, 100.3],
    [412.9, 100.3],
    [415.7, 101.7],
    [418.3, 103.6],
    [420.7, 105.7],
    [423, 108],
  ],
  [
    [412, 119],
    [413, 118],
  ],
  [
    [425, 125],
    [427.9, 126.2],
    [430.9, 127.1],
    [433.9, 127.9],
    [437, 128.5],
    [440.1, 128.9],
    [443.2, 129.2],
    [446.3, 129.4],
    [449.4, 129.5],
    [452.5, 129.5],
    [455.6, 129.5],
    [458.8, 129.4],
    [461.9, 129.2],
    [465, 129],
  ],
  [
    [443, 128],
    [442.2, 124.9],
    [441.4, 121.9],
    [440.6, 118.8],
    [439.6, 115.8],
    [438.6, 112.8],
    [437.6, 109.8],
    [436.3, 106.9],
    [434.9, 104.1],
    [433.3, 101.4],
    [431.2, 99],
    [428.6, 97.4],
    [426.3, 99],
    [427, 102],
  ],
  [
    [452, 109],
    [448.9, 109.8],
    [445.8, 109.2],
    [443.3, 107.3],
    [441.8, 104.5],
    [441.9, 101.3],
    [444.5, 99.8],
    [447.3, 101.3],
    [449.3, 103.7],
    [450.9, 106.5],
    [451.9, 109.5],
    [451.6, 107.3],
    [451.4, 104.1],
    [452.1, 101],
    [454.8, 100],
    [457.2, 102.1],
    [458.9, 104.7],
    [460.5, 107.5],
    [462.1, 109.7],
    [462.4, 106.5],
    [462, 103.4],
    [461.3, 100.2],
    [461.9, 100.7],
    [463.5, 103.4],
    [465.4, 106],
    [467.6, 108.4],
    [470.3, 109.9],
    [471.9, 107.7],
    [471.6, 104.5],
    [471.2, 101.3],
    [471.4, 99.8],
    [473, 102.5],
    [474.8, 105.2],
    [476.8, 107.6],
    [479.3, 109.6],
    [481.6, 108.6],
    [481.8, 105.5],
    [481.9, 102.3],
    [483.9, 100],
    [486.9, 101.1],
    [489.3, 103.2],
    [491.3, 105.6],
    [493.3, 108.1],
    [495.2, 109.4],
    [495.4, 106.2],
    [494.9, 103],
    [494.2, 99.9],
    [495.1, 101],
    [496.7, 103.7],
    [498.6, 106.3],
    [500.9, 108.6],
    [503.7, 110],
    [504.9, 107.3],
    [504.6, 104.1],
    [504.1, 101],
    [504.6, 100.1],
    [506.2, 102.9],
    [508, 105.5],
    [510.1, 107.9],
    [512.7, 109.7],
    [514.6, 108.3],
    [514.8, 105.1],
    [515, 101.9],
    [517.3, 100],
    [520.5, 99.9],
    [523.6, 100.3],
    [526.7, 101.1],
    [529.7, 102.2],
    [532.6, 103.6],
    [535.4, 105.2],
    [538, 107],
    [540.5, 108.9],
    [543, 111],
  ],
];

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

function signature(count: number): Markup[] {
  const strokes: Markup[] = [];
  let left = count;
  SIGNATURE.forEach((points, at) => {
    if (left > 0)
      strokes.push({
        id: `signature-${at}`,
        kind: "ink",
        page,
        points: points.slice(0, left),
        color: INK_COLORS[1]!,
        width: 2,
      });
    left -= points.length;
  });
  return strokes;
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

  show({ look: "signature" }, 500);
  show({ tool: "ink" }, 450);
  const marked = scene.plan.markups;
  const points = SIGNATURE.reduce((sum, stroke) => sum + stroke.length, 0);
  for (let count = 4; count < points; count += 4)
    show(
      { plan: { ...scene.plan, markups: [...marked, ...signature(count)] } },
      34,
    );
  show(
    { plan: { ...scene.plan, markups: [...marked, ...signature(points)] } },
    700,
  );

  show({ look: "all", tool: "select" }, 600);
  show({ menu: true }, 900);
  show({ menu: false, saved: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
