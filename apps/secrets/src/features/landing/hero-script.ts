import { homeItems } from "~/features/landing/demo-home";

export interface HeroScene {
  // Characters in the master password field.
  typed: number;
  // Percent of the unlock, null while it does not run.
  progress: number | null;
  unlocked: boolean;
  // How many items are readable.
  opened: number;
  pressed: boolean;
  copied: boolean;
}

export const PASSWORD_LENGTH = 16;
export const COPIED_ITEM = "item-power";

function buildFrames() {
  let scene: HeroScene = {
    typed: 0,
    progress: null,
    unlocked: false,
    opened: 0,
    pressed: false,
    copied: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1100);
  for (let typed = 1; typed <= PASSWORD_LENGTH; typed++)
    show({ typed }, typed % 5 === 0 ? 170 : 85);
  show({}, 350);
  for (const progress of [0, 24, 51, 78, 100]) show({ progress }, 190);
  show({ progress: null, unlocked: true }, 700);
  homeItems.forEach((_, index) => show({ opened: index + 1 }, 170));
  show({}, 1300);
  show({ pressed: true }, 260);
  show({ pressed: false, copied: true }, 1000);
  return frames;
}

export const heroFrames = buildFrames();
