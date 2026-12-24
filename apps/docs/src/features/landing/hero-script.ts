import type { DocNode } from "~/features/documents/doc";
import type { BlockStyle } from "~/features/editor/components/use-toolbar-state";
import { bullets, doc, h, p, table } from "~/features/landing/demo-doc";
import { offer, planImage } from "~/features/landing/demo-offer";

export type HeroScene = {
  first: DocNode;
  // The second page appears when the text no longer fits on the first one.
  second: DocNode | null;
  writing: 1 | 2 | null;
  block: BlockStyle;
  // The toolbar button in use.
  tool: "table" | "list" | "image" | null;
  saving: boolean;
  menu: boolean;
  picked: "docx" | "pdf" | null;
  files: ("docx" | "pdf")[];
};

// How much of the terms fits under the list on page one.
const FITS = offer.terms.indexOf(" two. The");

function buildFrames() {
  const top: DocNode[] = [p(offer.date, "right")];
  let scene: HeroScene = {
    first: doc(...top, p()),
    second: null,
    writing: 1,
    block: "paragraph",
    tool: null,
    saving: false,
    menu: false,
    picked: null,
    files: [],
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  // Writes a block on page one, a few letters at a time.
  function type(
    build: (part: string) => DocNode,
    value: string,
    step: number,
    ms: number,
  ) {
    for (let end = step; end < value.length + step; end += step)
      show({ first: doc(...top, build(value.slice(0, end))) }, ms);
  }

  show({}, 700);
  show({ saving: true }, 0);
  type(p, offer.heading, 1, 42);
  show({}, 260);
  top.push(h(1, offer.heading));
  show({ first: doc(...top), block: "h1" }, 700);
  type(p, offer.intro, 3, 34);
  show({ block: "paragraph" }, 200);
  top.push(p(offer.intro));

  const empty = offer.prices.map((row, i) =>
    i === 0 ? row : row.map(() => ""),
  );
  show({ first: doc(...top, table(empty)), tool: "table", writing: null }, 520);
  for (let row = 1; row < offer.prices.length; row++)
    show(
      {
        first: doc(
          ...top,
          table([...offer.prices.slice(0, row + 1), ...empty.slice(row + 1)]),
        ),
        tool: null,
      },
      190,
    );
  top.push(table(offer.prices));

  show({ writing: 1, block: "h2" }, 200);
  type((part) => h(2, part), offer.needsHeading, 2, 40);
  top.push(h(2, offer.needsHeading));
  offer.needs.forEach((item, i) => {
    const done = offer.needs.slice(0, i);
    show({ block: "paragraph", tool: "list" }, 60);
    type((part) => bullets([...done, part]), item, 2, 34);
  });
  top.push(bullets(offer.needs));
  show({ block: "h2", tool: null }, 120);
  type((part) => h(2, part), offer.termsHeading, 1, 70);
  const page1 = doc(...top);
  top.push(h(2, offer.termsHeading));
  show({ block: "paragraph" }, 120);
  type(p, offer.terms.slice(0, FITS), 2, 36);
  show({}, 420);

  // One more word, and the heading goes to the next page together with its text.
  const next: DocNode[] = [h(2, offer.termsHeading)];
  show(
    {
      first: page1,
      second: doc(...next, p(offer.terms.slice(0, FITS + 5))),
      writing: 2,
    },
    1300,
  );
  for (let end = FITS + 5; end < offer.terms.length + 3; end += 3)
    show({ second: doc(...next, p(offer.terms.slice(0, end))) }, 30);
  next.push(p(offer.terms));
  show({ block: "h2" }, 100);
  for (let end = 2; end < offer.placeHeading.length + 2; end += 2)
    show({ second: doc(...next, h(2, offer.placeHeading.slice(0, end))) }, 40);
  next.push(h(2, offer.placeHeading));
  next.push(planImage);
  show(
    {
      second: doc(...next),
      tool: "image",
      block: "paragraph",
      writing: null,
    },
    900,
  );
  for (let end = 2; end < offer.name.length + 2; end += 2)
    show(
      {
        second: doc(...next, p(offer.name.slice(0, end))),
        tool: null,
        writing: 2,
      },
      44,
    );
  show({ saving: false, writing: null }, 700);
  show({ menu: true }, 700);
  show({ picked: "docx" }, 300);
  show({ picked: null, files: ["docx"] }, 1100);
  show({ picked: "pdf" }, 300);
  show({ picked: null, files: ["docx", "pdf"] }, 900);
  show({ menu: false }, 0);
  return frames;
}

export const heroFrames = buildFrames();
