import type { DemoPage } from "~/features/landing/demo-pages";
import { packing, sauna, soup } from "~/features/landing/demo-pages";

// The lines the page about the weekend gets. Each one ends in a link to another page.
export const LINES: { text: string; page: DemoPage; search: string }[] = [
  { text: "The night before, tick off the ", page: packing, search: "pack" },
  { text: "Jaan lights the fire, see ", page: sauna, search: "sau" },
  { text: "Dinner for five is ", page: soup, search: "per" },
];

export type TrailScene = {
  // The line being written. The lines before it are done.
  line: number;
  typed: number;
  // The text after "[[" while the link menu is open.
  search: string | null;
  saving: boolean;
  shared: boolean;
};

function buildTrail() {
  let scene: TrailScene = {
    line: 0,
    typed: 0,
    search: null,
    saving: false,
    shared: false,
  };
  const frames: { ms: number; scene: TrailScene }[] = [];
  function show(change: Partial<TrailScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 400);
  LINES.forEach(({ text, search }, line) => {
    for (let typed = 1; typed <= text.length; typed++)
      show({ typed, saving: true }, typed % 4 === 0 ? 44 : 24);
    show({ search: "" }, 480);
    for (let end = 1; end <= search.length; end++)
      show({ search: search.slice(0, end) }, 130);
    show({}, 450);
    show({ line: line + 1, typed: 0, search: null }, 1150);
  });
  show({ saving: false }, 500);
  show({ shared: true }, 0);
  return frames;
}

export const trailFrames = buildTrail();
