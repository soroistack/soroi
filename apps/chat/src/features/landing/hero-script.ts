import { REPLIES } from "~/features/landing/demo-messages";

export const QUESTION_TEXT = "Can we bake a kringel for 40 by Saturday at 10?";
export const ANSWER_TEXT = "Yes, I have the van from 8.";

export type HeroScene = {
  // How much of the question stands in the text field of the channel.
  typed: number;
  asked: boolean;
  // Somebody has seen the question.
  seen: boolean;
  replies: number;
  // The channel goes on with something else.
  movedOn: boolean;
  // How much of the answer Rasmus has written.
  answered: number;
  // How many people have ticked the question.
  ticks: number;
};

function buildFrames() {
  let scene: HeroScene = {
    typed: 0,
    asked: false,
    seen: false,
    replies: 0,
    movedOn: false,
    answered: 0,
    ticks: 0,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 700);
  for (let typed = 1; typed <= QUESTION_TEXT.length; typed++)
    show({ typed }, typed % 5 === 0 ? 58 : 30);
  show({}, 350);
  show({ typed: 0, asked: true }, 800);
  show({ seen: true }, 900);
  show({ replies: 1 }, 1700);
  show({ replies: 2 }, 900);
  show({ movedOn: true }, 1000);
  show({ replies: 3 }, 1700);
  for (let answered = 1; answered <= ANSWER_TEXT.length; answered++)
    show({ answered }, answered % 5 === 0 ? 62 : 34);
  show({}, 350);
  show({ answered: 0, replies: 4 }, 1300);
  show({ replies: REPLIES }, 900);
  for (let ticks = 1; ticks <= 3; ticks++) show({ ticks }, 380);
  show({}, 0);
  return frames;
}

export const heroFrames = buildFrames();
