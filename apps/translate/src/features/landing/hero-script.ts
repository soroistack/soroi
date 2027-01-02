import type { DemoLocale } from "~/features/landing/demo-project";
import { demoKeys } from "~/features/landing/demo-project";

export const button = demoKeys.find((row) => row.key === "booking.button")!
  .values as Record<DemoLocale, string>;
export const COMMAND = "translate pull";

export interface HeroScene {
  pressed: boolean;
  row: boolean;
  editing: boolean;
  typed: number;
  save: "open" | "pressed" | "saved" | null;
  agent: boolean;
  command: number;
  pulled: boolean;
  site: DemoLocale;
}

function buildFrames() {
  let scene: HeroScene = {
    pressed: false,
    row: false,
    editing: false,
    typed: 0,
    save: null,
    agent: false,
    command: 0,
    pulled: false,
    site: "en",
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1300);
  show({ pressed: true }, 300);
  show({ pressed: false, row: true }, 1500);
  show({ editing: true }, 450);
  for (let typed = 1; typed <= button.et.length; typed++) show({ typed }, 65);
  show({ save: "open" }, 700);
  show({ save: "pressed" }, 250);
  show({ save: "saved", editing: false }, 900);
  show({ agent: true }, 1500);
  for (let command = 1; command <= COMMAND.length; command++)
    show({ command }, 45);
  show({}, 350);
  show({ pulled: true }, 1100);
  show({ site: "et" }, 1200);
  return frames;
}

export const heroFrames = buildFrames();
