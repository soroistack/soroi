import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec, Frame, SpecInput } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { textFor } from "~/features/designs/bind";
import { normalizeSpec } from "~/features/designs/spec";

// The posts of a made-up bakery in Viljandi. Everything on them is an ordinary element of the
// canvas: text, boxes and circles. The screenshots show the same posts.

type Node = SpecInput["nodes"][number];
type TextInput = Extract<Node, { type: "text" }>;
type ShapeInput = Extract<Node, { type: "shape" }>;
type Box = [x: number, y: number, w: number, h: number];

export const BRAND = "Pagar Tamm";

export const pagarTamm: Language = {
  id: "pagar-tamm",
  name: BRAND,
  colors: {
    background: "#cbe0ee",
    surface: "#f6fafc",
    ink: "#14263b",
    muted: "#4b6076",
    accent: "#a3182f",
    accentInk: "#ffffff",
  },
  headlineFont: "sofia-condensed",
  bodyFont: "instrument",
  radius: 46,
  footer: "Viljandi · pagartamm.example",
  voice: "Short and dry, like Mari on the phone. Speak to one person.",
  rules: "Always say the day. Prices with VAT. Never more than one bun.",
};

const CRUST = "#c98242";
const LID = "#e0a35c";
const CREAM = "#fffaf0";
const PILL = 999;

const shape = (
  id: string,
  name: string,
  [x, y, w, h]: Box,
  fill: string,
  more: Partial<ShapeInput> = {},
): Node => ({ type: "shape", id, name, x, y, w, h, fill, ...more });

const text = (
  id: string,
  name: string,
  [x, y, w, h]: Box,
  size: number,
  more: Partial<TextInput>,
): Node => ({ type: "text", id, name, x, y, w, h, size, ...more });

const headline = (box: Box, size: number, more: Partial<TextInput> = {}) =>
  text("headline", "Headline", box, size, {
    bind: "headline",
    font: "$headline",
    weight: 800,
    lineHeight: 0.9,
    letterSpacing: -0.015,
    ...more,
  });

const body = (box: Box, size: number, more: Partial<TextInput> = {}) =>
  text("body", "Body", box, size, {
    bind: "body",
    weight: 500,
    lineHeight: 1.35,
    ...more,
  });

const brand = (box: Box, size: number, more: Partial<TextInput> = {}) =>
  text("brand", "Brand", box, size, { bind: "brand", weight: 650, ...more });

const button = (
  [x, y, w, h]: Box,
  size: number,
  fill = "$accent",
  color = "$accentInk",
): Node[] => [
  shape("button", "Button", [x, y, w, h], fill, { radius: "$radius" }),
  text(
    "cta",
    "Button text",
    [x, y + (h - size * 1.1) / 2, w, size * 1.1],
    size,
    { bind: "cta", weight: 700, align: "center", color },
  ),
];

// The parts of a cream bun at some place and scale, back to front.
const bunBoxes = (x: number, y: number, scale: number) => {
  const part = (dx: number, dy: number, w: number, h: number): Box => [
    x + dx * scale,
    y + dy * scale,
    w * scale,
    h * scale,
  ];
  return {
    plate: part(0, 452, 620, 48),
    base: part(40, 245, 540, 235),
    cream1: part(62, 150, 210, 190),
    cream2: part(348, 150, 210, 190),
    cream3: part(190, 100, 240, 240),
    lid: part(150, 0, 320, 150),
  };
};

const bun = (x: number, y: number, scale: number): Node[] => {
  const boxes = bunBoxes(x, y, scale);
  const round = { shape: "ellipse" } as const;
  return [
    shape("plate", "Plate", boxes.plate, "$surface", { radius: PILL }),
    shape("base", "Bun", boxes.base, CRUST, { radius: PILL }),
    shape("cream1", "Cream left", boxes.cream1, CREAM, round),
    shape("cream2", "Cream right", boxes.cream2, CREAM, round),
    shape("cream3", "Cream", boxes.cream3, CREAM, round),
    shape("lid", "Lid", boxes.lid, LID, round),
  ];
};

const design = (
  name: string,
  background: string,
  nodes: Node[],
  sizes: DesignSpec["sizes"] = {},
) =>
  normalizeSpec({
    name,
    base: "instagram-portrait",
    background,
    nodes,
    sizes,
  });

const frame = ([x, y, w, h]: Box, size?: number): Frame => ({
  x,
  y,
  w,
  h,
  ...(size ? { size } : {}),
});

// The bun post in one more size. What is left out is hidden there.
function bunSize(parts: {
  bun: [x: number, y: number, scale: number];
  headline: [Box, number];
  button: [Box, number];
  brand?: [Box, number];
  body?: [Box, number];
}): Record<string, Frame> {
  const boxes = Object.entries(bunBoxes(...parts.bun));
  const [[x, y, w, h], size] = parts.button;
  const hidden = { x: 0, y: 0, w: 10, h: 10, hidden: true };
  return {
    ...Object.fromEntries(boxes.map(([id, box]) => [id, frame(box)])),
    headline: frame(...parts.headline),
    button: frame([x, y, w, h]),
    cta: frame([x, y + (h - size * 1.1) / 2, w, size * 1.1], size),
    brand: parts.brand ? frame(...parts.brand) : hidden,
    body: parts.body ? frame(...parts.body) : hidden,
  };
}

const times = (frames: Record<string, Frame>, scale: number) =>
  Object.fromEntries(
    Object.entries(frames).map(([id, item]) => [
      id,
      {
        ...item,
        x: item.x * scale,
        y: item.y * scale,
        w: item.w * scale,
        h: item.h * scale,
        ...(item.size ? { size: item.size * scale } : {}),
      },
    ]),
  );

const square = bunSize({
  brand: [[70, 60, 500, 44], 36],
  headline: [[66, 106, 760, 270], 150],
  bun: [292, 402, 0.8],
  body: [[70, 850, 470, 130], 31],
  button: [[690, 872, 320, 92], 34],
});

const story = bunSize({
  brand: [[80, 210, 600, 54], 46],
  headline: [[74, 276, 960, 350], 194],
  bun: [153, 736, 1.25],
  body: [[80, 1430, 760, 180], 44],
  button: [[80, 1640, 400, 116], 44],
});

const wide = bunSize({
  brand: [[64, 58, 400, 36], 28],
  headline: [[61, 98, 560, 210], 114],
  bun: [604, 96, 0.86],
  body: [[64, 340, 440, 116], 28],
  button: [[64, 492, 270, 80], 30],
});

export const bunDesign = design(
  "Bun",
  "$background",
  [
    brand([80, 78, 600, 48], 40),
    headline([80, 132, 920, 336], 187),
    ...bun(230, 512, 1),
    body([80, 1092, 480, 154], 38),
    ...button([660, 1119, 340, 100], 40),
  ],
  {
    "instagram-square": square,
    "facebook-feed": square,
    "google-square": times(square, 1200 / 1080),
    "instagram-story": story,
    "facebook-story": story,
    "facebook-link": wide,
    "google-landscape": wide,
    "google-rectangle": bunSize({
      headline: [[17, 18, 220, 76], 42],
      bun: [126, 108, 0.25],
      button: [[18, 194, 92, 34], 13],
    }),
    "google-leaderboard": bunSize({
      bun: [24, 8, 0.148],
      headline: [[142, 9, 210, 74], 41],
      body: [[352, 27, 210, 36], 13.5],
      button: [[588, 22, 116, 46], 16],
    }),
  },
);

export const bunCopies: CopyInput[] = [
  {
    headline: "Cream buns\nare back",
    body: "For Shrove Tuesday, 9 February. We fill them at six in the morning.",
    cta: "Order a box",
    kicker: "",
    points: [],
  },
  {
    headline: "Eat first,\nsledge later",
    body: "Shrove Tuesday is 9 February. The hill is free, a bun is 3.20 €.",
    cta: "Save me one",
    kicker: "",
    points: [],
  },
  {
    headline: "Filled at 6,\ngone by 10",
    body: "Come early on Tuesday, 9 February. Or order a box and sleep in.",
    cta: "Order a box",
    kicker: "",
    points: [],
  },
  {
    headline: "One day\na year",
    body: "Cream buns, only on Shrove Tuesday, 9 February. We bake until noon.",
    cta: "See the shop",
    kicker: "",
    points: [],
  },
];

// The bun post with its words written into the elements, for the canvas demos.
export const bunOnCanvas: DesignSpec = {
  ...bunDesign,
  nodes: bunDesign.nodes.map((node) =>
    node.type === "text"
      ? {
          ...node,
          text: textFor(node, bunCopies[0]!, BRAND, pagarTamm),
          bind: null,
        }
      : node,
  ),
};

// Six buns from above, one of them eaten.
const tray = [0, 1, 2, 3, 4, 5].flatMap((i): Node[] => {
  const x = 90 + (i % 3) * 310;
  const y = 90 + Math.floor(i / 3) * 310;
  if (i === 4)
    return [
      shape("crumb1", "Crumb", [x + 96, y + 150, 26, 26], CRUST, {
        shape: "ellipse",
      }),
      shape("crumb2", "Crumb", [x + 150, y + 112, 16, 16], CRUST, {
        shape: "ellipse",
      }),
      shape("crumb3", "Crumb", [x + 166, y + 168, 20, 20], CRUST, {
        shape: "ellipse",
      }),
    ];
  return [
    shape(`base${i}`, "Bun", [x, y, 280, 280], CRUST, { shape: "ellipse" }),
    shape(`cream${i}`, "Cream", [x + 26, y + 26, 228, 228], CREAM, {
      shape: "ellipse",
    }),
    shape(`lid${i}`, "Lid", [x + 58, y + 58, 164, 164], LID, {
      shape: "ellipse",
    }),
  ];
});

export const bunRound = [
  bunDesign,
  design("Tray", "$surface", [
    shape("tray", "Tray", [50, 50, 980, 670], "$background", {
      radius: "$radius",
    }),
    ...tray,
    headline([75, 776, 930, 340], 176),
    body([80, 1136, 520, 150], 34, { color: "$muted" }),
    ...button([680, 1160, 320, 96], 38),
  ]),
  design("Loud", "$accent", [
    brand([80, 78, 600, 48], 40, { color: "$accentInk" }),
    headline([72, 150, 980, 760], 246, {
      color: "$accentInk",
      lineHeight: 0.84,
    }),
    body([80, 1010, 420, 210], 38, { color: "$accentInk" }),
    ...bun(540, 860, 0.95),
  ]),
  design("Six in the morning", "$ink", [
    shape("lamp", "Window", [430, 560, 960, 960], "#f2b441", {
      shape: "ellipse",
    }),
    ...bun(560, 860, 0.76),
    brand([80, 78, 600, 48], 40, { color: "$surface" }),
    headline([75, 132, 930, 340], 189, { color: "$surface" }),
    body([80, 1020, 330, 240], 34, { color: "$surface" }),
  ]),
];

export type DemoPost = { spec: DesignSpec; copy: CopyInput };

export const bakerPost: DemoPost = {
  copy: {
    headline: "Baker wanted\nin Viljandi",
    body: "Five mornings a week, four until noon. Call Mari, not before one.",
    cta: "Write to Mari",
    kicker: "",
    points: [],
  },
  spec: design(
    "Rolling pin",
    "$accent",
    [
      brand([80, 78, 600, 48], 40, { color: "$accentInk" }),
      headline([80, 132, 960, 340], 140, { color: "$accentInk" }),
      shape("handle", "Handle", [60, 690, 960, 74], CRUST, { radius: PILL }),
      shape("pin", "Pin", [200, 590, 680, 274], LID, { radius: "$radius" }),
      body([80, 1092, 500, 160], 38, { color: "$accentInk" }),
      ...button([640, 1122, 360, 100], 40, "$accentInk", "$accent"),
    ],
    {
      "instagram-square": {
        brand: frame([70, 60, 500, 44], 36),
        headline: frame([70, 106, 920, 270], 134),
        handle: frame([60, 580, 960, 64]),
        pin: frame([200, 490, 680, 244]),
        body: frame([70, 850, 470, 130], 31),
        button: frame([660, 872, 350, 92]),
        cta: frame([660, 899, 350, 38], 34),
      },
    },
  ),
};

export const flagDayPost: DemoPost = {
  copy: {
    headline: "Open on 24\nFebruary",
    body: "Rye bread and coffee from eight until two. Then we go home too.",
    cta: "Opening times",
    kicker: "",
    points: [],
  },
  spec: design(
    "Three stripes",
    "$surface",
    [
      shape("blue", "Blue", [0, 0, 1080, 190], "#0072ce"),
      shape("black", "Black", [0, 190, 1080, 190], "#101010"),
      shape("white", "White", [0, 380, 1080, 190], "#ffffff"),
      headline([80, 660, 930, 340], 165),
      body([80, 1092, 480, 160], 38, { color: "$muted" }),
      ...button([640, 1122, 360, 100], 40),
    ],
    {
      "instagram-square": {
        blue: frame([0, 0, 1080, 140]),
        black: frame([0, 140, 1080, 140]),
        white: frame([0, 280, 1080, 140]),
        headline: frame([66, 490, 900, 270], 150),
        body: frame([70, 850, 470, 130], 31),
        button: frame([660, 872, 350, 92]),
        cta: frame([660, 899, 350, 38], 34),
      },
    },
  ),
};
