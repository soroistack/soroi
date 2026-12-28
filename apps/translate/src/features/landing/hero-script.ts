import type { DemoLocale } from "~/features/landing/demo-project";
import { englishChange, othersChange } from "~/features/landing/demo-project";

export interface HeroScene {
  // The hours in each language, while they are typed.
  hours: Record<DemoLocale, string>;
  // The language with the caret in it.
  editing: DemoLocale | null;
  // The languages with a text that is not saved yet.
  pending: DemoLocale[];
  // The save form is open, with this many letters of the reason in it.
  reason: number | null;
  pressed: boolean;
  // How many of the two changes are saved.
  saved: number;
  // How far the thread went: 1 is Estonian, 2 is Finnish too.
  reached: number;
}

function buildFrames() {
  let scene: HeroScene = {
    hours: { en: "24", et: "24", fi: "24" },
    editing: null,
    pending: [],
    reason: null,
    pressed: false,
    saved: 0,
    reached: 0,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(locale: DemoLocale, pending: DemoLocale[]) {
    const hours = (text: string) => ({ ...scene.hours, [locale]: text });
    show({ editing: locale }, 420);
    show({ hours: hours(""), pending }, 150);
    show({ hours: hours("4") }, 150);
    show({ hours: hours("48") }, 420);
  }
  function save(message: string) {
    show({ editing: null, reason: 0 }, 400);
    for (let reason = 1; reason <= message.length; reason++)
      show({ reason }, reason % 5 === 0 ? 55 : 28);
    show({}, 350);
    show({ pressed: true }, 220);
    show(
      { pressed: false, reason: null, pending: [], saved: scene.saved + 1 },
      0,
    );
  }

  show({}, 1100);
  type("en", ["en"]);
  save(englishChange[0]?.message ?? "");
  show({}, 1900);
  show({ reached: 1 }, 700);
  type("et", ["et"]);
  show({ reached: 2 }, 700);
  type("fi", ["et", "fi"]);
  save(othersChange[0]?.message ?? "");
  show({}, 0);
  return frames;
}

export const heroFrames = buildFrames();
