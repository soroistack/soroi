import { dinner } from "~/features/landing/demo-trip";
import { amountText } from "~/features/money/amount";

export interface HeroScene {
  title: string;
  amount: string;
  // The bill has its shares, and a thread runs from each one to its person.
  split: boolean;
  // The shares count in the balances.
  counted: boolean;
  pressed: boolean;
  paid: boolean;
}

function buildFrames() {
  let scene: HeroScene = {
    title: "",
    amount: "",
    split: false,
    counted: false,
    pressed: false,
    paid: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1300);
  for (let end = 1; end <= dinner.title.length; end++)
    show({ title: dinner.title.slice(0, end) }, end % 5 === 0 ? 62 : 34);
  show({}, 250);
  const amount = amountText(dinner.amount, "EUR");
  for (let end = 1; end <= amount.length; end++)
    show({ amount: amount.slice(0, end) }, 95);
  show({}, 350);
  show({ split: true }, 1350);
  show({ counted: true }, 2100);
  show({ pressed: true }, 260);
  show({ pressed: false, paid: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
