import { checksUntil } from "~/features/landing/demo-bakery";

export interface HeroScene {
  // How many checks of the day have run.
  checks: number;
  // How far the line has run before it falls: 1 to 4.
  up: number;
  // The clock of the status page.
  clock: string;
  // The first check failed: the thread comes down and the line falls.
  fell: boolean;
  // The stop of the line at the bottom: 1 at the issue, 2 at the status page, 3 at its end.
  down: number;
  // Errors that the issue has counted. 0 before it exists.
  events: number;
  // The status page is there.
  page: boolean;
  // Posted updates of the incident.
  updates: number;
  back: boolean;
  fixed: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    checks: checksUntil("13:58"),
    up: 1,
    clock: "13:58",
    fell: false,
    down: 0,
    events: 0,
    page: false,
    updates: 0,
    back: false,
    fixed: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 600);
  for (const clock of ["13:59", "14:00", "14:01"])
    show({ checks: checksUntil(clock), up: scene.up + 1, clock }, 550);
  show({ checks: checksUntil("14:02"), clock: "14:02", fell: true }, 1300);
  show({ checks: checksUntil("14:02", 30), down: 1 }, 700);
  show({ events: 1 }, 1100);
  for (const events of [2, 4, 7]) show({ events }, 260);
  show(
    { checks: checksUntil("14:04"), clock: "14:04", down: 2, page: true },
    1500,
  );
  show(
    { checks: checksUntil("14:05"), clock: "14:05", events: 9, updates: 1 },
    2200,
  );
  show(
    { checks: checksUntil("14:12"), clock: "14:12", events: 16, updates: 2 },
    2800,
  );
  show({ down: 3, events: 23 }, 500);
  show({ checks: checksUntil("14:21"), clock: "14:21", back: true }, 1300);
  show({ fixed: true }, 700);
  show({ checks: checksUntil("14:22"), clock: "14:22", updates: 3 }, 0);
  return frames;
}

export const heroFrames = buildFrames();
