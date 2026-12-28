import { BUSY_DAY, QUIET_DAY } from "~/features/landing/demo-sites";

export const POST = "The ice hole is open and the stove is hot. Book here:";

export interface HeroScene {
  typed: number;
  linked: boolean;
  posted: boolean;
  // Visitors are on their way from the post to the site.
  arriving: boolean;
  // Visitors of the sauna today.
  today: number;
  opened: boolean;
}

const STEPS = 48;

function buildFrames() {
  let scene: HeroScene = {
    typed: 0,
    linked: false,
    posted: false,
    arriving: false,
    today: QUIET_DAY,
    opened: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 900);
  for (let typed = 1; typed <= POST.length; typed++)
    show({ typed }, typed % 6 === 0 ? 60 : 30);
  show({}, 200);
  show({ linked: true }, 700);
  show({ posted: true }, 700);
  show({ arriving: true }, 900);
  for (let step = 1; step <= STEPS; step++) {
    const t = step / STEPS;
    const eased = t * t * (3 - 2 * t);
    show({ today: Math.round(QUIET_DAY + (BUSY_DAY - QUIET_DAY) * eased) }, 60);
  }
  show({ arriving: false }, 900);
  show({ opened: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
