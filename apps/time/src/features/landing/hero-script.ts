import { plantingPlan } from "~/features/landing/demo-hours";

export interface HeroScene {
  typed: number;
  picked: boolean;
  pressed: boolean;
  // How long the timer has run. null before Start.
  ms: number | null;
  stopped: boolean;
  // The report is out, and then the new hours are in it.
  report: boolean;
  billed: boolean;
}

const LENGTH =
  plantingPlan.endedAt!.getTime() - plantingPlan.startedAt.getTime();
const RUN_FRAMES = 84;

// Slow at first, so the seconds are seen, then fast.
const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

function buildFrames() {
  let scene: HeroScene = {
    typed: 0,
    picked: false,
    pressed: false,
    ms: null,
    stopped: false,
    report: false,
    billed: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 800);
  for (let typed = 1; typed <= plantingPlan.description.length; typed++)
    show({ typed }, 55);
  show({}, 250);
  show({ picked: true }, 600);
  show({ pressed: true }, 180);
  show({ pressed: false, ms: 0 }, 400);
  for (let i = 1; i <= RUN_FRAMES; i++)
    show({ ms: LENGTH * ease(i / RUN_FRAMES) }, 45);
  show({}, 350);
  show({ pressed: true }, 180);
  show({ pressed: false, stopped: true }, 1300);
  show({ report: true }, 1300);
  show({ billed: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
