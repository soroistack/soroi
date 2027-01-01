export interface HeroScene {
  events: number;
  open: boolean;
  fixed: boolean;
}

function buildFrames() {
  let scene: HeroScene = { events: 0, open: false, fixed: false };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1200);
  show({ events: 1 }, 1300);
  for (const events of [2, 4, 7]) show({ events }, 280);
  show({ events: 9, open: true }, 1900);
  for (const events of [12, 16, 19, 23]) show({ events }, 450);
  show({}, 2000);
  show({ fixed: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
