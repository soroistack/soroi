import { grete } from "~/features/landing/demo-inbox";

export const question = grete.messages[0]!;
export const answer = grete.messages[1]!;

export interface HeroScene {
  // The side a phone looks at. Wide screens show both.
  side: "theirs" | "ours";
  mailed: boolean;
  asking: number;
  asked: boolean;
  arrived: boolean;
  opened: boolean;
  answering: number;
  answered: boolean;
  delivered: boolean;
  taken: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    side: "ours",
    mailed: false,
    asking: 0,
    asked: false,
    arrived: false,
    opened: false,
    answering: 0,
    answered: false,
    delivered: false,
    taken: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(field: "asking" | "answering", text: string, ms: number) {
    for (let count = 2; count < text.length + 2; count += 2)
      show({ [field]: count }, ms);
  }

  show({}, 900);
  show({ mailed: true }, 900);
  type("asking", question.body, 45);
  show({}, 350);
  show({ asked: true }, 300);
  show({ arrived: true }, 1500);
  show({ opened: true }, 900);
  type("answering", answer.body, 45);
  show({}, 400);
  show({ answered: true }, 200);
  show({ side: "theirs", delivered: true }, 2400);
  show({ side: "ours", taken: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
