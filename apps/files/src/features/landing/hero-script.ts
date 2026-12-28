import { addedFiles, sentFiles } from "~/features/landing/demo-files";

export type HeroScene = {
  // The folder lies in the drawer. Before that it hangs over it.
  dropped: boolean;
  uploaded: number;
  link: "hidden" | "off" | "edit";
  copied: boolean;
  // The carpenter has the link open.
  opened: boolean;
  pressed: boolean;
  // How many files the carpenter has added, and how many of them are in Mari's folder.
  added: number;
  returned: number;
};

function buildFrames() {
  let scene: HeroScene = {
    dropped: false,
    uploaded: 0,
    link: "hidden",
    copied: false,
    opened: false,
    pressed: false,
    added: 0,
    returned: 0,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1100);
  show({ dropped: true }, 650);
  sentFiles.forEach((_, index) => show({ uploaded: index + 1 }, 280));
  show({}, 350);
  show({ link: "off" }, 700);
  show({ link: "edit" }, 850);
  show({ copied: true }, 650);
  show({ opened: true }, 1700);
  show({ pressed: true }, 260);
  show({ pressed: false }, 240);
  addedFiles.forEach((_, index) => show({ added: index + 1 }, 420));
  show({ copied: false }, 500);
  addedFiles.forEach((_, index) => show({ returned: index + 1 }, 700));
  show({}, 0);
  return frames;
}

export const heroFrames = buildFrames();
