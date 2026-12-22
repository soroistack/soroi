import type { Slide } from "~/features/decks/deck";
import { slideHeadline, slideWords } from "~/features/decks/deck";

// Plain checks for the MCP tools. A "block" note stops the write, because the slide would break
// its layout or read as machine-made. An "advice" note goes back with the result.

export type RuleNote = {
  level: "block" | "advice";
  slide?: number;
  text: string;
};

const EMOJI = /\p{Extended_Pictographic}/u;
const DASH = /[–—]/;
const NUMBERED = /^\s*(\d{1,2}[.)]|0\d\b)/;
const ENDINGS =
  /^(thank you|thanks|questions\??|any questions\??|q ?& ?a|the end)[.!]*$/i;
const FILLER = [
  "leverage",
  "synergy",
  "synergies",
  "seamless",
  "seamlessly",
  "robust",
  "cutting-edge",
  "game-changer",
  "game changer",
  "unlock",
  "unleash",
  "empower",
  "revolutionize",
  "revolutionise",
  "delve",
  "elevate",
  "streamline",
  "holistic",
  "paradigm",
  "next-level",
  "best-in-class",
  "world-class",
  "in today's",
  "journey",
  "landscape",
];
const FILLER_RE = new RegExp(
  `\\b(${FILLER.map((word) => word.replace(/[-']/g, "[-' ]?")).join("|")})\\b`,
  "i",
);

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Notes for one slide. `at` is its slide number in the deck. */
export function checkSlide(slide: Slide, at?: number): RuleNote[] {
  const notes: RuleNote[] = [];
  const block = (text: string) =>
    notes.push({ level: "block", slide: at, text });
  const advice = (text: string) =>
    notes.push({ level: "advice", slide: at, text });
  const words = slideWords(slide).filter(Boolean);
  const all = words.join("\n");

  if (EMOJI.test(all))
    block("Remove the emoji. Slides use words and numbers only.");
  if (DASH.test(all))
    advice("Replace the long dash with a comma, a colon or a full stop.");
  const filler = all.match(FILLER_RE);
  if (filler) advice(`"${filler[0]}" is filler. Say what actually happens.`);
  if (/!/.test(all))
    advice("Drop the exclamation mark. Let the content carry the weight.");
  if (
    words.some(
      (text) =>
        text.length > 12 && text === text.toUpperCase() && /[A-Z]/.test(text),
    )
  )
    advice("Write in sentence case, not capitals.");

  const headline =
    slide.kind === "statement" || slide.kind === "quote"
      ? ""
      : slideHeadline(slide);
  if (headline.length > 110)
    block(
      `The headline has ${headline.length} characters. Keep it under 110, ideally under 70.`,
    );
  else if (headline.length > 75)
    advice("The headline is long. Aim for one line of about 60 characters.");

  switch (slide.kind) {
    case "point": {
      if (slide.bullets.length > 4)
        block(
          `${slide.bullets.length} bullets. Use at most 4, or split the slide.`,
        );
      if (slide.body && slide.bullets.length > 0)
        advice("Use body or bullets, not both.");
      if (wordCount(slide.body) > 45)
        advice(
          "The body is long. Keep it under 45 words; the rest goes in the notes.",
        );
      if (slide.bullets.some((item) => wordCount(item) > 16))
        advice("Keep each bullet under 16 words.");
      if (slide.bullets.some((item) => NUMBERED.test(item)))
        advice("Drop the numbers in front of the bullets.");
      if (wordCount(slide.title) <= 2)
        advice("Write the title as the takeaway, not a topic label.");
      break;
    }
    case "statement":
      if (wordCount(slide.text) > 24)
        advice("A statement works best under 20 words.");
      break;
    case "numbers": {
      if (slide.items.length > 3) block("Show at most 3 numbers on one slide.");
      if (slide.items.some((item) => item.value.length > 9))
        block('A big number has at most 9 characters, e.g. "€1.2 M".');
      const round = slide.items.filter((item) =>
        /^[^\d]*(10|25|50|75|100|1000)[^\d]*$/.test(
          item.value.replace(/\s/g, ""),
        ),
      );
      if (round.length > 0)
        advice(
          "Round numbers like 50% or 10x read as made up. Use the real figure.",
        );
      break;
    }
    case "chart":
      checkChart(slide.chart, block, advice);
      if (!slide.source) advice("Add the source of the data.");
      break;
    case "compare":
      for (const side of [slide.left, slide.right]) {
        if (side.points.length > 4)
          block(
            `"${side.label}" has ${side.points.length} points. Use at most 4.`,
          );
      }
      break;
    case "table":
      if (slide.rows.length > 6)
        block(
          `${slide.rows.length} rows. A slide table has at most 6; put the rest in an appendix.`,
        );
      if (slide.columns.length > 5)
        block(`${slide.columns.length} columns. Use at most 5.`);
      if (slide.rows.some((row) => row.length !== slide.columns.length))
        block("Every row needs one value per column.");
      if (slide.highlightRow > slide.rows.length)
        block("highlightRow points past the last row.");
      break;
    case "timeline":
      if (slide.steps.length > 6) block("A timeline has at most 6 steps.");
      if (slide.current > slide.steps.length)
        block("current points past the last step.");
      if (slide.steps.some((step) => NUMBERED.test(step.label)))
        advice("Drop the numbers in front of the steps.");
      break;
    case "quote":
      if (wordCount(slide.quote) > 45)
        advice("Shorten the quote to the part that matters.");
      if (!slide.name) advice("Say who said it.");
      break;
    case "close": {
      if (ENDINGS.test(slide.title.trim()))
        block(
          "End on the decision, the next steps or the summary, not on thanks or questions.",
        );
      if (slide.variant === "next" && slide.steps.length === 0)
        block("A next-steps close needs steps.");
      if (
        slide.variant === "next" &&
        slide.steps.some((step) => !step.who || !step.when)
      )
        advice("Give every next step an owner and a date.");
      if (slide.variant === "summary" && slide.points.length === 0)
        block("A summary close needs points.");
      if (slide.variant === "decision" && !slide.body && !slide.number)
        advice("Say what exactly you ask for.");
      break;
    }
    case "cover":
      if (ENDINGS.test(slide.title.trim())) block("That is not a title.");
      break;
    default:
      break;
  }
  return notes;
}

function checkChart(
  chart: Extract<Slide, { kind: "chart" }>["chart"],
  block: (text: string) => void,
  advice: (text: string) => void,
) {
  const { type, labels, series } = chart;
  if (series.some((item) => item.values.length !== labels.length))
    block(`Every series needs ${labels.length} values, one per label.`);
  const values = series.flatMap((item) => item.values);
  if (type !== "line" && type !== "slope" && values.some((value) => value < 0))
    block("Bars and donut parts cannot be negative. Use a line chart.");
  if ((type === "bar" || type === "stacked") && labels.length > 6)
    block(`${labels.length} bars. Use at most 6, or a line chart.`);
  if (type === "hbar" && labels.length > 8)
    block(`${labels.length} bars. Use at most 8.`);
  if ((type === "line" || type === "slope") && series.length > 4)
    block(`${series.length} lines. Use at most 4.`);
  if (type === "slope" && labels.length !== 2)
    block("A slope chart has exactly 2 labels: before and after.");
  if (type === "donut" && (labels.length < 2 || labels.length > 3))
    block("A donut has 2 or 3 parts. Use a bar chart for more.");
  if (
    (type === "donut" || type === "bar" || type === "hbar") &&
    series.length > 1
  )
    block(`A ${type} chart has one series. Use stacked or line for more.`);
  if (type === "stacked" && series.length < 2)
    block("A stacked chart needs at least 2 series.");
  const named = type === "line" || type === "slope" || type === "stacked";
  if (named && series.some((item) => !item.name))
    block("Name every series: the names label the lines and parts.");
  if (!chart.highlight)
    advice("Set highlight to what the audience should look at.");
  else if (
    !(named ? series.map((item) => item.name) : labels).includes(
      chart.highlight,
    )
  )
    block(
      `highlight "${chart.highlight}" matches no ${named ? "series name" : "label"}.`,
    );
  if (values.length >= 3 && values.every((value) => value % 10 === 0))
    advice("Every value is a round number. Check that the data is real.");
}

/** Notes about the deck as a whole: how it opens, ends and flows. */
export function checkDeck(slides: Slide[]): RuleNote[] {
  const notes: RuleNote[] = [];
  const main = slides.filter((slide) => !slide.appendix);
  if (main.length >= 4) {
    if (main[0]?.kind !== "cover")
      notes.push({ level: "advice", text: "Start with a cover slide." });
    if (main.at(-1)?.kind !== "close")
      notes.push({
        level: "advice",
        text: "End with a close slide: the decision, the next steps or a summary.",
      });
  }
  let run = 0;
  for (const slide of main) {
    run = slide.kind === "point" && slide.bullets.length > 0 ? run + 1 : 0;
    if (run === 3) {
      notes.push({
        level: "advice",
        text: "Three bullet slides in a row. Turn one into a number, a chart or a statement.",
      });
      break;
    }
  }
  return notes;
}

export function formatNotes(notes: RuleNote[]) {
  return notes
    .map((note) => `${note.slide ? `Slide ${note.slide}: ` : ""}${note.text}`)
    .join("\n");
}
