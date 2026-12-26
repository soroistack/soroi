import type { Gap, Guide, Rect } from "~/features/designs/snap";
import { neighborGaps, snapMove } from "~/features/designs/snap";
import { FORMATS, formatById } from "~/features/export/formats";
import { bunOnCanvas } from "~/features/landing/demo-posts";

type Point = { x: number; y: number };

export type HeroScene = {
  // The elements on the canvas so far, and where the moved ones are.
  shown: string[];
  at: Record<string, Point>;
  // The elements that are in place. They show in every size.
  placed: string[];
  // How much of the headline is typed.
  typed: number;
  selected: string[];
  guides: Guide[];
  gaps: Gap[];
  pointer: Point | null;
  // How long the elements travel to their place in this scene.
  travel: number;
  // How many sizes have come out.
  sizes: number;
  pressed: boolean;
  zipped: boolean;
};

const base = formatById(bunOnCanvas.base);
const canvas = { w: base.width, h: base.height };
// The editor snaps from 6 pixels on the screen. The canvas is a bit under half its size here.
const SNAP = 14;

const nodeOf = (id: string) => bunOnCanvas.nodes.find((n) => n.id === id)!;
const union = (rects: Rect[]): Rect => {
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x,
    h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y,
  };
};

const headline = nodeOf("headline");
export const HEADLINE = headline.type === "text" ? headline.text : "";

function buildFrames() {
  let scene: HeroScene = {
    shown: ["brand"],
    at: {},
    placed: ["brand", "headline"],
    typed: 0,
    selected: [],
    guides: [],
    gaps: [],
    pointer: null,
    travel: 0,
    sizes: 0,
    pressed: false,
    zipped: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  // Drags elements from a distance to almost their place. The editor's own rule does the rest.
  function drag(
    ids: string[],
    from: Point,
    miss: Point,
    times: { grab: number; move: number; rest: number },
  ) {
    const lead = union(ids.map(nodeOf));
    const others = bunOnCanvas.nodes.filter(
      (n) => scene.shown.includes(n.id) && !ids.includes(n.id),
    );
    const place = (by: Point) => ({
      at: {
        ...scene.at,
        ...Object.fromEntries(
          ids.map((id) => {
            const node = nodeOf(id);
            return [id, { x: node.x + by.x, y: node.y + by.y }];
          }),
        ),
      },
      pointer: {
        x: lead.x + by.x + lead.w * 0.6,
        y: lead.y + by.y + lead.h * 0.55,
      },
    });
    const near = { ...lead, x: lead.x + miss.x, y: lead.y + miss.y };
    const snap = snapMove(near, others, canvas, SNAP);
    const landed = { x: miss.x + snap.dx, y: miss.y + snap.dy };
    show(
      {
        ...place(from),
        shown: [...scene.shown, ...ids],
        selected: ids,
        gaps: [],
        travel: 0,
      },
      times.grab,
    );
    show({ ...place(miss), travel: times.move }, times.move);
    show(
      {
        ...place(landed),
        placed: [...scene.placed, ...ids],
        guides: snap.guides,
        gaps: snap.gaps,
        travel: 70,
      },
      times.rest,
    );
    show(
      {
        guides: [],
        gaps:
          ids.length === 1
            ? neighborGaps(
                { ...lead, x: lead.x + landed.x, y: lead.y + landed.y },
                others,
                canvas,
              )
            : [],
      },
      ids[0] === "lid" ? 900 : 60,
    );
  }

  show({}, 350);
  for (let end = 1; end <= HEADLINE.length; end++)
    show(
      { shown: ["brand", "headline"], typed: end, selected: ["headline"] },
      42,
    );
  show({ selected: [] }, 200);
  show({ sizes: 1 }, 500);
  for (let size = 2; size <= FORMATS.length; size++) show({ sizes: size }, 60);
  show({}, 250);
  drag(
    ["plate", "base"],
    { x: 270, y: 170 },
    { x: 12, y: 0 },
    { grab: 260, move: 460, rest: 420 },
  );
  drag(
    ["cream1", "cream2", "cream3"],
    { x: -190, y: -120 },
    { x: -8, y: 0 },
    { grab: 200, move: 420, rest: 420 },
  );
  drag(
    ["lid"],
    { x: 270, y: -330 },
    { x: -8, y: -9 },
    { grab: 320, move: 760, rest: 700 },
  );
  show(
    {
      shown: [...scene.shown, "body"],
      placed: [...scene.placed, "body"],
      selected: ["body"],
      gaps: [],
    },
    380,
  );
  drag(
    ["button", "cta"],
    { x: -150, y: -160 },
    { x: 8, y: 9 },
    { grab: 240, move: 440, rest: 520 },
  );
  show({ selected: [], pointer: null }, 700);
  show({ pressed: true }, 260);
  show({ pressed: false, zipped: true }, 900);
  return frames;
}

export const heroFrames = buildFrames();
