import { sunday } from "~/features/landing/demo-workspace";

export interface HeroScene {
  // The shortcut that is pressed right now.
  pressed: "new" | "create" | null;
  // The New issue dialog is open.
  writing: boolean;
  typed: number;
  menu: "assignee" | "label" | null;
  assigned: boolean;
  labeled: boolean;
  // The column the new issue is in, counted from the left. null before it exists.
  stop: number | null;
  lifted: boolean;
  commented: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    pressed: null,
    writing: false,
    typed: 0,
    menu: null,
    assigned: false,
    labeled: false,
    stop: null,
    lifted: false,
    commented: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 900);
  show({ pressed: "new" }, 260);
  show({ writing: true }, 300);
  show({ pressed: null }, 350);
  for (let typed = 1; typed <= sunday.title.length; typed++)
    show({ typed }, typed % 5 === 0 ? 62 : 34);
  show({}, 300);
  show({ menu: "assignee" }, 750);
  show({ menu: null, assigned: true }, 350);
  show({ menu: "label" }, 700);
  show({ menu: null, labeled: true }, 600);
  show({ pressed: "create" }, 320);
  show({ writing: false, stop: 0 }, 450);
  show({ pressed: null }, 900);
  show({ stop: 1, lifted: true }, 700);
  show({ lifted: false }, 800);
  show({ stop: 2, lifted: true }, 700);
  show({ lifted: false }, 450);
  show({ commented: true }, 800);
  show({ stop: 3, lifted: true }, 700);
  show({ lifted: false }, 0);
  return frames;
}

export const heroFrames = buildFrames();
