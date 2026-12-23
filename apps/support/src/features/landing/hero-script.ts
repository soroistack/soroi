import { grete } from "~/features/landing/demo-inbox";

export const question = grete.messages[0]!;
export const answer = grete.messages[1]!;
export const email = grete.conversation.customerEmail!;

export interface HeroScene {
  // The side a phone looks at. Wide screens show both.
  side: "theirs" | "ours";
  // How much is typed of the question, the address and the answer.
  asking: number;
  asked: boolean;
  // The question is in the inbox.
  arrived: boolean;
  addressing: number;
  addressed: boolean;
  // Grete has closed the page.
  gone: boolean;
  // It is the next morning.
  morning: boolean;
  // Liis has the conversation open.
  opened: boolean;
  answering: number;
  answered: boolean;
  mailed: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    side: "theirs",
    asking: 0,
    asked: false,
    arrived: false,
    addressing: 0,
    addressed: false,
    gone: false,
    morning: false,
    opened: false,
    answering: 0,
    answered: false,
    mailed: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(
    field: "asking" | "addressing" | "answering",
    text: string,
    ms: number,
  ) {
    for (let count = 2; count < text.length + 2; count += 2)
      show({ [field]: count }, ms);
  }

  show({}, 800);
  type("asking", question.body, 50);
  show({}, 350);
  show({ asked: true }, 300);
  show({ arrived: true }, 1200);
  type("addressing", email, 80);
  show({}, 300);
  show({ addressed: true }, 900);
  show({ gone: true }, 1000);
  show({ side: "ours", morning: true }, 1100);
  show({ opened: true }, 800);
  type("answering", answer.body, 45);
  show({}, 350);
  show({ answered: true }, 1000);
  show({ side: "theirs", mailed: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
