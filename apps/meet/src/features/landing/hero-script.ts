import { jaan, liis, mari, toomas } from "~/features/landing/demo-call";

// In the order they open the link. Jaan has his camera off.
export const joiners = [liis, { ...jaan, picture: undefined }, toomas];

export type HeroScene = {
  copied: boolean;
  // How many people have the link open, and how many of them are in the call.
  sent: number;
  joined: number;
  // The typed part of the guest's name.
  typed: string;
  pressed: boolean;
  speaking: string | null;
  sharing: boolean;
};

function buildFrames() {
  let scene: HeroScene = {
    copied: false,
    sent: 0,
    joined: 0,
    typed: "",
    pressed: false,
    speaking: null,
    sharing: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 900);
  show({ copied: true }, 700);
  joiners.forEach((person, index) => {
    show({ sent: index + 1, speaking: null }, 1100);
    if (person.guest)
      for (let end = 1; end <= person.name.length; end++)
        show({ typed: person.name.slice(0, end) }, 75);
    show({ pressed: true }, 320);
    show({ pressed: false, joined: index + 1 }, 800);
    show({ speaking: index === 0 ? mari.id : person.id }, 1000);
  });
  show({ speaking: jaan.id }, 700);
  show({ sharing: true }, 2200);
  show({ speaking: toomas.id }, 1600);
  return frames;
}

export const heroFrames = buildFrames();
