import { z } from "zod/v4";

// Shared by the browser, the server and the MCP tools. A slide is a kind plus its words and
// numbers. The layouts place everything, so nobody sets positions, sizes or colours.

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;
export const MAX_DECK_BYTES = 2_000_000;
export const MAX_IMAGE_BYTES = 6_000_000;
export const MAX_SLIDES = 200;

const line = (max: number) => z.string().trim().max(max);
const lines = (max: number, length: number) =>
  z.array(line(length).min(1)).max(max);

// An image is a link the agent gives (https) or a picture uploaded in the editor (/files/...).
const imageSource = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (value) =>
      /^https:\/\/\S+$/.test(value) || /^\/files\/[\w/-]+$/.test(value),
    "An image is an https link or an uploaded file.",
  );

const common = {
  id: z.string().min(1).max(40),
  notes: line(4000).default("").describe("Speaker notes. Not on the slide."),
  build: z
    .boolean()
    .default(false)
    .describe("Show the list items one per click when presenting."),
  appendix: z
    .boolean()
    .default(false)
    .describe("Backup slide. Presenting stops before appendix slides."),
};

const title = line(140).describe(
  "The takeaway as a short sentence, not a topic label.",
);

export const coverSlide = z.object({
  ...common,
  kind: z.literal("cover"),
  title: line(140).min(1),
  subtitle: line(200).default(""),
  byline: line(120).default("").describe("Who presents, e.g. a name and team."),
  date: line(60).default(""),
});

export const sectionSlide = z.object({
  ...common,
  kind: z.literal("section"),
  title: line(140).min(1),
  subtitle: line(200).default(""),
});

export const statementSlide = z.object({
  ...common,
  kind: z.literal("statement"),
  text: line(300).min(1).describe("One sentence the audience should remember."),
  note: line(200).default("").describe("A small line under it, e.g. a source."),
});

export const pointSlide = z.object({
  ...common,
  kind: z.literal("point"),
  title: title.min(1),
  body: line(600)
    .default("")
    .describe("A short paragraph. Use body or bullets."),
  bullets: lines(6, 160).default([]),
  image: imageSource.optional().describe("Shown on the right half."),
});

export const numbersSlide = z.object({
  ...common,
  kind: z.literal("numbers"),
  title: title.default(""),
  items: z
    .array(
      z.object({
        value: line(16)
          .min(1)
          .describe('The number as shown, e.g. "1 240" or "18.6 s".'),
        label: line(100).min(1),
        change: line(60).default("").describe('e.g. "+12% on 2025".'),
      }),
    )
    .min(1)
    .max(4),
});

export const CHART_TYPES = [
  "bar",
  "hbar",
  "line",
  "stacked",
  "slope",
  "donut",
] as const;

export const chartSlide = z.object({
  ...common,
  kind: z.literal("chart"),
  title: title.min(1),
  chart: z.object({
    type: z.enum(CHART_TYPES),
    labels: lines(24, 40)
      .min(1)
      .describe("Categories, x values or donut parts."),
    series: z
      .array(
        z.object({
          name: line(40).default(""),
          values: z.array(z.number().finite()).max(24),
        }),
      )
      .min(1)
      .max(6),
    highlight: line(40)
      .default("")
      .describe(
        "The label (bar, donut) or series name (line, slope, stacked) in the accent colour.",
      ),
    prefix: z.string().max(6).default("").describe('e.g. "€".'),
    suffix: z
      .string()
      .max(10)
      .default("")
      .describe('e.g. "%" or " s" with its space.'),
    annotation: line(120)
      .default("")
      .describe("One short note at the highlighted value."),
  }),
  source: line(160).default(""),
});

const side = z.object({
  label: line(60).min(1),
  body: line(400).default(""),
  points: lines(5, 140).default([]),
});

export const compareSlide = z.object({
  ...common,
  kind: z.literal("compare"),
  title: title.min(1),
  left: side,
  right: side,
  highlight: z.enum(["none", "left", "right"]).default("none"),
});

export const tableSlide = z.object({
  ...common,
  kind: z.literal("table"),
  title: title.min(1),
  columns: lines(6, 40).min(2),
  rows: z.array(lines(6, 80)).min(1).max(8),
  highlightRow: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe("1 is the first row. 0 is none."),
  source: line(160).default(""),
});

export const timelineSlide = z.object({
  ...common,
  kind: z.literal("timeline"),
  title: title.min(1),
  steps: z
    .array(
      z.object({
        when: line(30).min(1),
        label: line(60).min(1),
        detail: line(140).default(""),
      }),
    )
    .min(2)
    .max(7),
  current: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe("1 is the first step. 0 is none."),
});

export const quoteSlide = z.object({
  ...common,
  kind: z.literal("quote"),
  quote: line(400).min(1),
  name: line(80).default(""),
  role: line(120).default(""),
});

export const imageSlide = z.object({
  ...common,
  kind: z.literal("image"),
  src: imageSource.or(z.literal("")).default(""),
  title: line(140).default(""),
  caption: line(200).default(""),
  fit: z.enum(["cover", "contain"]).default("cover"),
});

export const closeSlide = z.object({
  ...common,
  kind: z.literal("close"),
  variant: z
    .enum(["decision", "next", "summary"])
    .describe(
      "decision: the ask. next: who does what by when. summary: the points to remember.",
    ),
  title: title.min(1),
  body: line(400).default(""),
  number: line(16)
    .default("")
    .describe("decision only: one key figure, e.g. the budget."),
  numberLabel: line(80).default(""),
  steps: z
    .array(
      z.object({
        what: line(120).min(1),
        who: line(60).default(""),
        when: line(40).default(""),
      }),
    )
    .max(5)
    .default([]),
  points: lines(4, 160).default([]),
  contact: line(160)
    .default("")
    .describe("Name, e-mail or link on the last line."),
});

export const slideSchema = z.discriminatedUnion("kind", [
  coverSlide,
  sectionSlide,
  statementSlide,
  pointSlide,
  numbersSlide,
  chartSlide,
  compareSlide,
  tableSlide,
  timelineSlide,
  quoteSlide,
  imageSlide,
  closeSlide,
]);

export type Slide = z.infer<typeof slideSchema>;
export type SlideKind = Slide["kind"];
export type SlideOf<K extends SlideKind> = Extract<Slide, { kind: K }>;
export type ChartSpec = SlideOf<"chart">["chart"];

export const SLIDE_KINDS: { kind: SlideKind; label: string }[] = [
  { kind: "cover", label: "Cover" },
  { kind: "section", label: "Section" },
  { kind: "statement", label: "Statement" },
  { kind: "point", label: "Point" },
  { kind: "numbers", label: "Numbers" },
  { kind: "chart", label: "Chart" },
  { kind: "compare", label: "Compare" },
  { kind: "table", label: "Table" },
  { kind: "timeline", label: "Timeline" },
  { kind: "quote", label: "Quote" },
  { kind: "image", label: "Image" },
  { kind: "close", label: "Close" },
];

export const ACCENTS = {
  blue: "#2457d6",
  teal: "#0f7c80",
  green: "#2f7d3b",
  amber: "#b26a00",
  red: "#c4372c",
  graphite: "#3d4148",
} as const;

export type Accent = keyof typeof ACCENTS;

export const lookSchema = z.object({
  theme: z.enum(["light", "dark"]).default("light"),
  accent: z.enum(Object.keys(ACCENTS) as [Accent, ...Accent[]]).default("blue"),
});

export type DeckLook = z.infer<typeof lookSchema>;

export const DEFAULT_LOOK: DeckLook = { theme: "light", accent: "blue" };

export function slideId() {
  return crypto.randomUUID().slice(0, 13).replace("-", "");
}

export function deckTitle(title: string) {
  return title.trim() || "Untitled deck";
}

/** A blank slide of a kind, with words that show what goes where. */
export function blankSlide(kind: SlideKind, id = slideId()): Slide {
  const base = { id, notes: "", build: false, appendix: false };
  switch (kind) {
    case "cover":
      return {
        ...base,
        kind,
        title: "Title of the talk",
        subtitle: "",
        byline: "",
        date: "",
      };
    case "section":
      return { ...base, kind, title: "Section title", subtitle: "" };
    case "statement":
      return { ...base, kind, text: "One sentence to remember.", note: "" };
    case "point":
      return {
        ...base,
        kind,
        title: "The point of this slide",
        body: "",
        bullets: [],
      };
    case "numbers":
      return {
        ...base,
        kind,
        title: "",
        items: [{ value: "0", label: "What the number counts", change: "" }],
      };
    case "chart":
      return {
        ...base,
        kind,
        title: "What the chart shows",
        chart: {
          type: "bar",
          labels: ["A", "B", "C"],
          series: [{ name: "", values: [3, 5, 4] }],
          highlight: "",
          prefix: "",
          suffix: "",
          annotation: "",
        },
        source: "",
      };
    case "compare":
      return {
        ...base,
        kind,
        title: "How the two options differ",
        left: { label: "Before", body: "", points: [] },
        right: { label: "After", body: "", points: [] },
        highlight: "none",
      };
    case "table":
      return {
        ...base,
        kind,
        title: "What the table shows",
        columns: ["Item", "Value"],
        rows: [["First", "1"]],
        highlightRow: 0,
        source: "",
      };
    case "timeline":
      return {
        ...base,
        kind,
        title: "How we get there",
        steps: [
          { when: "Now", label: "First step", detail: "" },
          { when: "Later", label: "Next step", detail: "" },
        ],
        current: 0,
      };
    case "quote":
      return { ...base, kind, quote: "What someone said.", name: "", role: "" };
    case "image":
      return {
        ...base,
        kind,
        src: "",
        title: "",
        caption: "",
        fit: "cover",
      };
    case "close":
      return {
        ...base,
        kind,
        variant: "next",
        title: "What happens next",
        body: "",
        number: "",
        numberLabel: "",
        steps: [],
        points: [],
        contact: "",
      };
  }
}

/** The main words of a slide: its title, or the text that plays that part. */
export function slideHeadline(slide: Slide) {
  switch (slide.kind) {
    case "statement":
      return slide.text;
    case "quote":
      return slide.quote;
    case "image":
      return slide.title || slide.caption;
    case "numbers":
      return (
        slide.title ||
        slide.items.map((item) => `${item.value} ${item.label}`).join(", ")
      );
    default:
      return slide.title;
  }
}

/** Every word on a slide, notes left out. For search and the rule checks. */
export function slideWords(slide: Slide): string[] {
  switch (slide.kind) {
    case "cover":
      return [slide.title, slide.subtitle, slide.byline, slide.date];
    case "section":
      return [slide.title, slide.subtitle];
    case "statement":
      return [slide.text, slide.note];
    case "point":
      return [slide.title, slide.body, ...slide.bullets];
    case "numbers":
      return [
        slide.title,
        ...slide.items.flatMap((item) => [item.value, item.label, item.change]),
      ];
    case "chart":
      return [
        slide.title,
        ...slide.chart.labels,
        ...slide.chart.series.map((series) => series.name),
        slide.chart.annotation,
        slide.source,
      ];
    case "compare":
      return [
        slide.title,
        ...[slide.left, slide.right].flatMap((item) => [
          item.label,
          item.body,
          ...item.points,
        ]),
      ];
    case "table":
      return [
        slide.title,
        ...slide.columns,
        ...slide.rows.flat(),
        slide.source,
      ];
    case "timeline":
      return [
        slide.title,
        ...slide.steps.flatMap((step) => [step.when, step.label, step.detail]),
      ];
    case "quote":
      return [slide.quote, slide.name, slide.role];
    case "image":
      return [slide.title, slide.caption];
    case "close":
      return [
        slide.title,
        slide.body,
        slide.number,
        slide.numberLabel,
        ...slide.steps.flatMap((step) => [step.what, step.who, step.when]),
        ...slide.points,
        slide.contact,
      ];
  }
}

export function deckText(slides: Slide[]) {
  return slides
    .flatMap((slide) => [...slideWords(slide), slide.notes])
    .filter(Boolean)
    .join("\n");
}

/** How many clicks a slide's builds take. Zero when it shows all at once. */
export function buildSteps(slide: Slide) {
  if (!slide.build) return 0;
  switch (slide.kind) {
    case "point":
      return slide.bullets.length;
    case "numbers":
      return slide.items.length;
    case "compare":
      return 2;
    case "timeline":
      return slide.steps.length;
    case "chart":
      return slide.chart.type === "line" || slide.chart.type === "stacked"
        ? slide.chart.series.length
        : 0;
    case "close":
      return slide.variant === "next"
        ? slide.steps.length
        : slide.variant === "summary"
          ? slide.points.length
          : 0;
    case "table":
      return slide.rows.length;
    default:
      return 0;
  }
}

/** Keeps the words that fit when a slide changes kind. */
export function changeKind(slide: Slide, kind: SlideKind): Slide {
  const next = blankSlide(kind, slide.id);
  const headline = slideHeadline(slide);
  const carried = {
    notes: slide.notes,
    build: slide.build,
    appendix: slide.appendix,
  };
  switch (next.kind) {
    case "statement":
      return { ...next, ...carried, text: headline || next.text };
    case "quote":
      return { ...next, ...carried, quote: headline || next.quote };
    case "image":
      return {
        ...next,
        ...carried,
        title: "title" in slide ? slide.title : "",
      };
    case "numbers":
      return {
        ...next,
        ...carried,
        title: "title" in slide ? slide.title : "",
      };
    default:
      return { ...next, ...carried, title: headline || next.title };
  }
}

// One change to a deck. The editor queues these and the server applies them in order, so two
// people editing different slides never undo each other.
export const deckOp = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("put"),
    slide: slideSchema,
    // Where a new slide goes: after this slide id, null for the start, missing for the end.
    after: z.string().max(40).nullable().optional(),
  }),
  z.object({ type: z.literal("delete"), id: z.string().max(40) }),
  z.object({
    type: z.literal("order"),
    ids: z.array(z.string().max(40)).max(MAX_SLIDES),
  }),
  z.object({ type: z.literal("look"), look: lookSchema }),
]);

export type DeckOp = z.infer<typeof deckOp>;
export type DeckState = { slides: Slide[]; look: DeckLook };

export function applyOp(state: DeckState, op: DeckOp): DeckState {
  switch (op.type) {
    case "put": {
      const at = state.slides.findIndex((slide) => slide.id === op.slide.id);
      if (at >= 0) {
        const slides = [...state.slides];
        slides[at] = op.slide;
        return { ...state, slides };
      }
      const slides = [...state.slides];
      const cut =
        op.after === undefined
          ? slides.length
          : op.after === null
            ? 0
            : slides.findIndex((slide) => slide.id === op.after) + 1 ||
              slides.length;
      slides.splice(cut, 0, op.slide);
      return { ...state, slides };
    }
    case "delete":
      return {
        ...state,
        slides: state.slides.filter((slide) => slide.id !== op.id),
      };
    case "order": {
      // Ids the sender did not know keep their place at the end.
      const byId = new Map(state.slides.map((slide) => [slide.id, slide]));
      const ordered = op.ids.flatMap((id) => {
        const slide = byId.get(id);
        byId.delete(id);
        return slide ? [slide] : [];
      });
      return { ...state, slides: [...ordered, ...byId.values()] };
    }
    case "look":
      return { ...state, look: op.look };
  }
}

/** The slides a presentation steps through. Appendix slides stay out. */
export function presentedSlides(slides: Slide[]) {
  return slides.filter((slide) => !slide.appendix);
}
