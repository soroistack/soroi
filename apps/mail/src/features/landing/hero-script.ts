export const HERO_REPLY =
  "Hi Rain! Yes, 200 is fine. I can bring them on Thursday at ten.";

export type HeroKey = "down" | "open" | "reply" | "send";

export interface HeroScene {
  cursor: number;
  open: boolean;
  writing: boolean;
  typed: number;
  sent: boolean;
  pressed: HeroKey | null;
}

function buildFrames() {
  let scene: HeroScene = {
    cursor: 0,
    open: false,
    writing: false,
    typed: 0,
    sent: false,
    pressed: null,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1500);
  show({ cursor: 1, pressed: "down" }, 900);
  show({ open: true, pressed: "open" }, 1900);
  show({ writing: true, pressed: "reply" }, 700);
  for (let typed = 3; typed < HERO_REPLY.length; typed += 3)
    show({ typed, pressed: null }, 60);
  show({ typed: HERO_REPLY.length }, 900);
  show({ sent: true, pressed: "send" }, 1400);
  show({ pressed: null }, 0);
  return frames;
}

export const heroFrames = buildFrames();
