import type { DocNode } from "~/features/pages/doc";

const text = (value: string): DocNode => ({ type: "text", text: value });
const p = (...content: DocNode[]): DocNode => ({ type: "paragraph", content });
const list = (...items: string[]): DocNode => ({
  type: "bulletList",
  content: items.map((item) => ({
    type: "listItem",
    content: [p(text(item))],
  })),
});
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

export type DemoPage = { id: string; title: string; doc: DocNode };

export const weekend = { id: "weekend", title: "Weekend in Võsu" };

// The pages the landing demo links to. The same texts are in the screenshots.
export const packing: DemoPage = {
  id: "packing",
  title: "Packing list",
  doc: doc(
    list(
      "Wool socks, two pairs",
      "Swimming things and a big towel",
      "Head torch",
      "Coffee, the good one",
      "Matches in a dry box",
    ),
  ),
};

export const sauna: DemoPage = {
  id: "sauna",
  title: "Heating the sauna",
  doc: doc(
    p(
      text(
        "Open the damper first. The stove smokes the whole room if you forget.",
      ),
    ),
    list(
      "Fill the water tank to the line",
      "Birch at the bottom, small and dry",
      "Add wood every 20 minutes, three times",
    ),
  ),
};

export const soup: DemoPage = {
  id: "soup",
  title: "Perch soup",
  doc: doc(
    p(text("Enough for five, or for four hungry ones.")),
    {
      type: "codeBlock",
      content: [
        text(
          "perch      1.2 kg\npotatoes   900 g\nleek       2\ncream      3 dl\ndill       a lot",
        ),
      ],
    },
    p(text("Boil the heads first. Fish goes in last, five minutes.")),
  ),
};

const where: DemoPage = {
  id: "where",
  title: "Where things are",
  doc: doc(
    p(
      text(
        "Ash from the stove goes in the tin bucket. Fuse box behind the coats. Water main under the kitchen sink, turn it right to close.",
      ),
    ),
    p(text("Spare key: ask Liis.")),
  ),
};

const bus: DemoPage = {
  id: "bus",
  title: "Bus times",
  doc: doc(
    p(
      text(
        "Friday 16:20 from the coach station, platform 7. Back on Sunday at 15:05.",
      ),
    ),
  ),
};

const books: DemoPage = {
  id: "books",
  title: "Books for the shelf",
  doc: doc(list("Kevade, Oskar Luts", "The Summer Book, Tove Jansson")),
};

const garden: DemoPage = {
  id: "garden",
  title: "Garden, what went where",
  doc: doc(
    p(
      text(
        "Potatoes by the fence, dill next to the steps. Currants need cutting in March.",
      ),
    ),
  ),
};

export const demoPages = [packing, sauna, where, soup, bus, books, garden];

export const pageTitles = [
  weekend.title,
  ...demoPages.map((page) => page.title),
];
