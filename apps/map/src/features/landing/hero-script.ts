import { demoTrips } from "~/features/landing/demo-trips";

export const HERO_QUERY = "botaanika";

export interface HeroScene {
  typed: number;
  // The first search result is under the pointer.
  aimed: boolean;
  picked: boolean;
  // The share of the usual way that is drawn, and of the way around.
  usual: number;
  around: number;
  jam: boolean;
  // The routes are in the panel.
  planned: boolean;
}

function buildFrames() {
  const { jamAt, forkOnFree, forkOnAround } = demoTrips.garden;
  let scene: HeroScene = {
    typed: 0,
    aimed: false,
    picked: false,
    usual: 0,
    around: 0,
    jam: false,
    planned: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1300);
  for (let typed = 1; typed <= HERO_QUERY.length; typed++)
    show({ typed }, typed % 4 === 0 ? 130 : 75);
  show({}, 700);
  show({ aimed: true }, 420);
  show({ picked: true, aimed: false }, 500);
  show({ usual: jamAt }, 1700);
  show({ jam: true }, 1500);
  show({ usual: forkOnFree }, 750);
  show({ around: forkOnAround }, 60);
  show({ around: 1 }, 1900);
  show({ planned: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
