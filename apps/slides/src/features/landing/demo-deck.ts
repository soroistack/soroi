import type { DeckLook, SlideKind, SlideOf } from "~/features/decks/deck";
import kiosk from "~/features/landing/kiosk.svg";

const base = { notes: "", build: false, appendix: false };
const HEADLINE = "Almost half the ice cream went in July";

export const demoLook: DeckLook = { theme: "light", accent: "amber" };

const cover: SlideOf<"cover"> = {
  ...base,
  id: "cover",
  kind: "cover",
  title: "One summer, one freezer",
  subtitle: "What the beach café in Võsu sold, and what it ran out of",
  byline: "Liis Tamm",
  date: "14 September 2026",
  notes: "Wait until Jaan has found a chair. Then start.",
};

export const heroChart: SlideOf<"chart"> = {
  ...base,
  id: "chart",
  kind: "chart",
  title: HEADLINE,
  chart: {
    type: "bar",
    labels: ["May", "June", "July", "August", "September"],
    series: [{ name: "", values: [214, 968, 2417, 1302, 187] }],
    highlight: "July",
    prefix: "",
    suffix: "",
    annotation: "Two days of rain all month",
  },
  source: "Source: the café till, summer 2026",
  notes: "Say the July number out loud: 2 417 of 5 088.",
};

const statement: SlideOf<"statement"> = {
  ...base,
  id: "statement",
  kind: "statement",
  text: HEADLINE,
  note: "And there was one freezer to keep it in.",
  notes: "Say nothing for a moment. Everyone here stood in that queue.",
};

const compare: SlideOf<"compare"> = {
  ...base,
  id: "compare",
  kind: "compare",
  title: "With two, nobody drives to Rakvere at noon",
  left: {
    label: "One freezer",
    body: "Empty by 14:00 on a warm Saturday.",
    points: ["A second trip to the warehouse", "Rhubarb is gone first"],
  },
  right: {
    label: "Two freezers",
    body: "Filled once, in the morning.",
    points: ["Lasts until closing", "Room for all five flavours"],
  },
  highlight: "right",
  notes: "Mari did the drive nine times. Let her tell it.",
};

const timeline: SlideOf<"timeline"> = {
  ...base,
  id: "timeline",
  kind: "timeline",
  title: "Ready before Midsummer",
  build: true,
  steps: [
    { when: "March", label: "Buy the freezer", detail: "Jaan has the van" },
    { when: "April", label: "New socket", detail: "Behind the counter" },
    { when: "May", label: "Doors open", detail: "Weekends only" },
    { when: "23 June", label: "Midsummer", detail: "Both freezers full" },
  ],
  current: 1,
  notes: "The steps come one click at a time. The socket is the slow part.",
};

const close: SlideOf<"close"> = {
  ...base,
  id: "close",
  kind: "close",
  variant: "decision",
  title: "Buy the second freezer in March",
  body: "Used, from a shop in Haapsalu that is closing.",
  number: "€640",
  numberLabel: "with the drive",
  steps: [],
  points: [],
  contact: "",
  notes: "Ask for a yes today. The shop keeps it until Friday.",
};

export const demoDeck = [cover, heroChart, statement, compare, timeline, close];

export const kindSlides: { [K in SlideKind]: SlideOf<K> } = {
  cover,
  section: {
    ...base,
    id: "section",
    kind: "section",
    title: HEADLINE,
    subtitle: "The warm month, day by day",
  },
  statement,
  point: {
    ...base,
    id: "point",
    kind: "point",
    title: HEADLINE,
    body: "",
    bullets: [
      "The sea was 21 degrees for two weeks",
      "The bus from Tallinn ran every hour",
      "The café in Käsmu was closed",
    ],
  },
  numbers: {
    ...base,
    id: "numbers",
    kind: "numbers",
    title: HEADLINE,
    items: [
      { value: "2 417", label: "sold in July", change: "" },
      { value: "5 088", label: "sold from May to September", change: "" },
    ],
  },
  chart: heroChart,
  compare,
  table: {
    ...base,
    id: "table",
    kind: "table",
    title: HEADLINE,
    columns: ["Flavour", "July", "All summer"],
    rows: [
      ["Vanilla", "731", "1 604"],
      ["Strawberry", "602", "1 187"],
      ["Rhubarb", "438", "902"],
      ["Black bread", "409", "841"],
      ["Blackcurrant", "237", "554"],
    ],
    highlightRow: 4,
    source: "",
  },
  timeline: { ...timeline, build: false },
  quote: {
    ...base,
    id: "quote",
    kind: "quote",
    quote: "I sold the last rhubarb at two. The queue was still at the door.",
    name: "Mari Tamm",
    role: "Behind the counter",
  },
  image: {
    ...base,
    id: "image",
    kind: "image",
    src: kiosk,
    title: HEADLINE,
    caption: "The café in Võsu, on a quiet morning",
    fit: "cover",
  },
  close,
};
