import { kitchenFiles } from "~/features/landing/demo-files";

export type HeroScene = {
  // The folder lies in the drawer. Before that it hangs over it.
  dropped: boolean;
  uploaded: number;
  opened: boolean;
  link: "hidden" | "off" | "view";
  copied: boolean;
};

function buildFrames() {
  let scene: HeroScene = {
    dropped: false,
    uploaded: 0,
    opened: false,
    link: "hidden",
    copied: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1100);
  show({ dropped: true }, 750);
  kitchenFiles.forEach((_, index) => show({ uploaded: index + 1 }, 420));
  show({}, 900);
  show({ opened: true }, 3200);
  show({ link: "off" }, 900);
  show({ link: "view" }, 1100);
  show({ copied: true }, 1400);
  show({ copied: false }, 0);
  return frames;
}

export const heroFrames = buildFrames();
