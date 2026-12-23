import { seenItems } from "~/features/landing/demo-team";

export interface HeroScene {
  // Threads run from the projects to the secrets Peeter can see.
  open: boolean;
  button: "rest" | "armed" | "busy" | "gone";
  revoked: boolean;
  // How many secrets show how often Peeter opened them.
  counted: number;
  toast: boolean;
  // The thread from the toast to the list.
  listed: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    open: false,
    button: "rest",
    revoked: false,
    counted: 0,
    toast: false,
    listed: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 900);
  show({ open: true }, 2400);
  show({ button: "armed" }, 1100);
  show({ button: "busy" }, 450);
  show({ button: "gone", revoked: true, open: false }, 1100);
  seenItems.forEach((_, index) => show({ counted: index + 1 }, 220));
  show({ toast: true }, 700);
  show({ listed: true }, 1000);
  return frames;
}

export const heroFrames = buildFrames();
