export interface HeroScene {
  comment: boolean;
  terminal: number;
  pushed: boolean;
  checks: "success" | "pending";
  approved: boolean;
  merged: boolean;
}

export const TERMINAL = [
  '$ git commit -am "Close at 22 on Sundays"',
  "$ git push",
  "To git.soroi.dev:vosu/booking.git",
  "   e41b07a..b81e07d  sunday-hours",
];

export const startScene: HeroScene = {
  comment: false,
  terminal: 0,
  pushed: false,
  checks: "success",
  approved: false,
  merged: false,
};

function buildFrames() {
  let scene = startScene;
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1400);
  show({ comment: true }, 1900);
  show({ terminal: 1 }, 1100);
  show({ terminal: 2 }, 800);
  show({ terminal: 4, pushed: true, checks: "pending" }, 1700);
  show({ checks: "success" }, 900);
  show({ approved: true }, 1300);
  show({ merged: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
