import { FORMATS } from "~/features/export/formats";
import { bunCopies } from "~/features/landing/demo-posts";

export type HeroScene = {
  agent: "waiting" | "working" | "done";
  designs: number;
  picked: boolean;
  open: boolean;
  headline: string;
  editing: "no" | "marked" | "typing";
  pointer: { x: number; y: number } | null;
  // How many sizes have come out.
  sizes: number;
  zipped: boolean;
};

export const AGENT_HEADLINE = "Time for\ncream buns";
const MARI_HEADLINE = bunCopies[0]!.headline;

function buildFrames() {
  let scene: HeroScene = {
    agent: "waiting",
    designs: 0,
    picked: false,
    open: false,
    headline: AGENT_HEADLINE,
    editing: "no",
    pointer: null,
    sizes: 0,
    zipped: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 550);
  show({ agent: "working" }, 550);
  for (let design = 1; design <= 3; design++) show({ designs: design }, 420);
  show({ agent: "done" }, 1400);
  show({ pointer: { x: 88, y: 88 } }, 300);
  show({ pointer: { x: 60, y: 56 } }, 700);
  show({ picked: true }, 600);
  show({ open: true }, 1000);
  show({ pointer: { x: 46, y: 24 } }, 650);
  show({ editing: "marked" }, 600);
  for (let end = 1; end <= MARI_HEADLINE.length; end++)
    show({ headline: MARI_HEADLINE.slice(0, end), editing: "typing" }, 65);
  show({}, 450);
  show({ editing: "no", pointer: null }, 500);
  for (let size = 1; size <= FORMATS.length; size++) show({ sizes: size }, 90);
  show({}, 350);
  show({ zipped: true }, 700);
  return frames;
}

export const heroFrames = buildFrames();
