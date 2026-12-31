import { LIIS_ANSWERS, REPLIES } from "~/features/landing/demo-messages";

export const QUESTION_TEXT = "Can we bake a kringel for 40 by Saturday at 10?";

export type HeroScene = {
  // How much of the question stands in the text field of the channel.
  typed: number;
  asked: boolean;
  // Somebody has seen the question.
  seen: boolean;
  replies: number;
  // How many people have ticked the question.
  ticks: number;
  // The other workspace has something new, and its chat opens.
  news: boolean;
  home: boolean;
  // How much of the answer stands in the text field at home.
  answered: number;
  sent: boolean;
  loved: boolean;
};

function buildFrames() {
  let scene: HeroScene = {
    typed: 0,
    asked: false,
    seen: false,
    replies: 0,
    ticks: 0,
    news: false,
    home: false,
    answered: 0,
    sent: false,
    loved: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 400);
  for (let typed = 2; typed <= QUESTION_TEXT.length; typed += 3)
    show({ typed }, 64);
  show({ typed: QUESTION_TEXT.length }, 250);
  show({ typed: 0, asked: true }, 500);
  show({ seen: true }, 450);
  for (let replies = 1; replies <= REPLIES; replies++) show({ replies }, 240);
  for (let ticks = 1; ticks <= 3; ticks++) show({ ticks }, 200);
  show({}, 350);
  show({ news: true }, 900);
  show({ home: true }, 2000);
  for (let answered = 2; answered <= LIIS_ANSWERS.length; answered += 2)
    show({ answered }, 70);
  show({}, 300);
  show({ answered: 0, sent: true }, 1000);
  show({ loved: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
