import type { ShareLevel } from "~/platform/router-types";
import { fromLiis, summer } from "~/features/landing/demo-library";

export const ALBUM = "Weekend on Saaremaa";

export type HeroScene = {
  // How many photos of the heap lie on their day.
  sorted: number;
  // The days with a tick, newest first.
  days: string[];
  pressed: boolean;
  // The album is open, with this much of its name typed.
  album: boolean;
  typed: number;
  jaan: ShareLevel;
  liis: ShareLevel;
  // How many photos of Liis are in the album.
  added: number;
};

function buildFrames() {
  let scene: HeroScene = {
    sorted: 0,
    days: [],
    pressed: false,
    album: false,
    typed: 0,
    jaan: "none",
    liis: "none",
    added: 0,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1300);
  summer.forEach((_, index) => show({ sorted: index + 1 }, 270));
  show({}, 1000);
  show({ days: ["2025-07-13"] }, 500);
  show({ days: ["2025-07-13", "2025-07-12"] }, 800);
  show({ pressed: true }, 260);
  show({ pressed: false, album: true }, 1000);
  for (let typed = 1; typed <= ALBUM.length; typed++) show({ typed }, 45);
  show({}, 600);
  show({ jaan: "view" }, 700);
  show({ liis: "add" }, 900);
  fromLiis.forEach((_, index) => show({ added: index + 1 }, 420));
  show({}, 0);
  return frames;
}

export const heroFrames = buildFrames();
