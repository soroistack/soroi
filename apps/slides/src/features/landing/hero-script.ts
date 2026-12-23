import type { SlideOf } from "~/features/decks/deck";
import { blankSlide } from "~/features/decks/deck";
import { chartToText, textToChart } from "~/features/editor/text-format";
import { heroChart } from "~/features/landing/demo-deck";

export type HeroField = "title" | "data" | "highlight" | "note" | "present";

export interface HeroScene {
  slide: SlideOf<"chart">;
  // The data field as typed. The chart follows it with every key.
  data: string;
  // The field that has the focus.
  field: HeroField | null;
  saving: boolean;
  // The fields that are done. Each has a thread to its place on the slide.
  wired: HeroField[];
  // The slide on the big screen, null while writing.
  presenting: string | null;
  // The next button of the presenter is pressed.
  pressed: boolean;
}

function buildFrames() {
  const blank = {
    ...(blankSlide("chart", heroChart.id) as SlideOf<"chart">),
    source: heroChart.source,
  };
  let scene: HeroScene = {
    slide: blank,
    data: chartToText(blank.chart),
    field: null,
    saving: false,
    wired: [],
    presenting: null,
    pressed: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function chart(change: Partial<SlideOf<"chart">["chart"]>) {
    return { ...scene.slide, chart: { ...scene.slide.chart, ...change } };
  }

  show({}, 900);
  show({ field: "title" }, 350);
  for (let end = 1; end <= heroChart.title.length; end++)
    show(
      {
        slide: { ...scene.slide, title: heroChart.title.slice(0, end) },
        saving: true,
      },
      end % 4 === 0 ? 48 : 28,
    );
  show({ wired: ["title"] }, 500);

  const data = chartToText(heroChart.chart);
  show({ field: "data" }, 350);
  for (let end = 1; end <= data.length; end++) {
    const text = data.slice(0, end);
    const row = data[end] === "\n" || end === data.length;
    show(
      { data: text, slide: chart(textToChart(text)) },
      row ? 320 : end % 3 === 0 ? 54 : 34,
    );
  }
  show({ wired: ["title", "data"] }, 700);

  show({ field: "highlight" }, 350);
  show({ slide: chart({ highlight: heroChart.chart.highlight }) }, 700);
  show({ field: "note" }, 250);
  const note = heroChart.chart.annotation;
  for (let end = 1; end <= note.length; end++)
    show({ slide: chart({ annotation: note.slice(0, end) }) }, 34);
  show({ field: null }, 400);
  show({ saving: false }, 700);

  show({ field: "present" }, 300);
  show({ field: null, presenting: "chart" }, 2000);
  show({ pressed: true }, 160);
  show({ pressed: false, presenting: "statement" }, 2300);
  show({ pressed: true }, 160);
  show({ pressed: false, presenting: "compare" }, 2600);
  show({ presenting: null }, 0);
  return frames;
}

export const heroFrames = buildFrames();
