import type { CopyDraft } from "~/features/copies/copy";
import type { Palette } from "~/features/designs/samples";
import type { DesignSpec } from "~/features/designs/spec";
import type { LanguageInput } from "~/features/languages/language";
import {
  cardDesign,
  frameDesign,
  LANGUAGE_FONTS,
  LANGUAGE_PALETTE,
  pointsDesign,
  posterDesign,
  splitDesign,
} from "~/features/designs/samples";

// Hand-made example posts for local testing without an AI agent. The brands are fictional:
// the repo is public.

export interface Example {
  title: string;
  brand: string;
  brief: string;
  link: string;
  designs: DesignSpec[];
  copies: CopyDraft[];
  // A second round made from one first-round design.
  variants?: { from: number; instruction: string; designs: DesignSpec[] };
  // Renders in ACME_LANGUAGE.
  inLanguage?: boolean;
  // Indexes into the designs (round 2 counts after round 1) and copies. Unpicked posts are left to try picking.
  picked?: { design: number; copy: number };
}

// A fictional house style, to show what a design language does.
export const ACME_LANGUAGE: LanguageInput = {
  name: "Acme house style",
  colors: {
    background: "#eef1ec",
    surface: "#ffffff",
    ink: "#13201b",
    muted: "#52605a",
    accent: "#0a7d55",
    accentInk: "#ffffff",
  },
  headlineFont: "sofia-condensed",
  bodyFont: "geist",
  radius: 32,
  footer: "Free for 30 days · acme.example",
  voice:
    "Calm and direct. Speak to one freelancer. Numbers over adjectives. No exclamation marks.",
  rules:
    "The second headline line names the benefit. End every post with the footer.",
};

// The house style's recurring kinds of post.
export const ACME_POST_TYPES = [
  {
    name: "Three reasons",
    spec: pointsDesign("Three reasons", LANGUAGE_PALETTE, LANGUAGE_FONTS),
  },
  {
    name: "Statement card",
    spec: cardDesign("Statement card", LANGUAGE_PALETTE, LANGUAGE_FONTS),
  },
];

const P = {
  inkLime: {
    background: "#111412",
    surface: "#1d221e",
    ink: "#f4f1ea",
    muted: "#a9ad9f",
    accent: "#d7ff3f",
    accentInk: "#111412",
  },
  limeField: {
    background: "#d7ff3f",
    surface: "#e8ff8f",
    ink: "#111412",
    muted: "#3c4720",
    accent: "#111412",
    accentInk: "#d7ff3f",
  },
  creamTomato: {
    background: "#f3ede2",
    surface: "#fffaf2",
    ink: "#1d1a16",
    muted: "#6b6258",
    accent: "#e8462e",
    accentInk: "#fff7ee",
  },
  mint: {
    background: "#dff1ec",
    surface: "#f4fbf9",
    ink: "#083b3a",
    muted: "#3f6664",
    accent: "#0a7d71",
    accentInk: "#ffffff",
  },
  sandNavy: {
    background: "#efe3cf",
    surface: "#fbf6ec",
    ink: "#18233b",
    muted: "#55607a",
    accent: "#18233b",
    accentInk: "#efe3cf",
  },
  tomato: {
    background: "#e8462e",
    surface: "#f26a55",
    ink: "#fff7ee",
    muted: "#ffd9cf",
    accent: "#fff7ee",
    accentInk: "#e8462e",
  },
  snow: {
    background: "#eef3f7",
    surface: "#ffffff",
    ink: "#0d2236",
    muted: "#4c5f72",
    accent: "#ff6a3d",
    accentInk: "#ffffff",
  },
  night: {
    background: "#0b1320",
    surface: "#16223a",
    ink: "#eef3f7",
    muted: "#9fb0c4",
    accent: "#ffb000",
    accentInk: "#0b1320",
  },
  black: {
    background: "#0a0a0a",
    surface: "#1c1c1c",
    ink: "#ffffff",
    muted: "#9a9a9a",
    accent: "#ff3b30",
    accentInk: "#ffffff",
  },
  gold: {
    background: "#0a0a0a",
    surface: "#1c1a14",
    ink: "#f3e6c4",
    muted: "#a39878",
    accent: "#c9a54a",
    accentInk: "#0a0a0a",
  },
} satisfies Record<string, Palette>;

export const EXAMPLES: Example[] = [
  {
    title: "Why freelancers pick Acme",
    brand: "Acme",
    brief:
      "Three reasons freelancers switch to Acme: invoices in two minutes, automatic reminders for late payers, and taxes ready at year end.",
    link: "https://acme.example/why",
    inLanguage: true,
    designs: [
      pointsDesign("Three reasons", LANGUAGE_PALETTE, LANGUAGE_FONTS),
      cardDesign("Statement", LANGUAGE_PALETTE, LANGUAGE_FONTS),
      posterDesign("House poster", LANGUAGE_PALETTE, LANGUAGE_FONTS, false),
    ],
    copies: [
      {
        kicker: "Three reasons, briefly:",
        headline: "Why freelancers\npick Acme",
        body: "Acme sends, reminds and files. You do the work you are paid for.",
        cta: "Your next invoice, in two minutes.",
        points: [
          {
            title: "Fast",
            text: "An invoice takes two minutes, not an evening.",
          },
          { title: "Reminders", text: "Acme chases late payers for you." },
          {
            title: "Taxes",
            text: "Your year-end numbers are ready in one click.",
          },
        ],
      },
      {
        kicker: "For freelancers who hate admin",
        headline: "Invoices done.\nEvenings back.",
        body: "Acme sends, reminds and files. You do the work you are paid for.",
        cta: "Try it free for 30 days.",
      },
    ],
    picked: { design: 0, copy: 0 },
  },
  {
    title: "Spring sale: 20% off every plan",
    brand: "Acme",
    brief:
      "Acme makes invoicing simple for freelancers. Spring sale: 20% off every plan until April 30. Sign up in two minutes, no card needed.",
    link: "https://acme.example/spring",
    designs: [
      posterDesign("Ink and lime", P.inkLime, {
        headline: "archivo",
        body: "instrument",
      }),
      frameDesign("Cream serif", P.creamTomato, {
        headline: "fraunces",
        body: "instrument",
      }),
      splitDesign("Mint split", P.mint, {
        headline: "bricolage",
        body: "instrument",
      }),
    ],
    copies: [
      {
        kicker: "Acme",
        headline: "20% off every plan",
        body: "Acme sends your invoices on time, every month. Spring prices until April 30.",
        cta: "Claim 20% off",
      },
      {
        kicker: "Acme",
        headline: "Get paid faster this spring",
        body: "Invoices that chase late payers for you. 20% off until April 30.",
        cta: "Start free",
      },
      {
        kicker: "Acme",
        headline: "Stop chasing invoices",
        body: "Acme reminds your clients, so you don't have to. Now 20% off.",
        cta: "Try Acme",
      },
    ],
    variants: {
      from: 0,
      instruction: "more lime, less black",
      designs: [
        posterDesign("Lime field", P.limeField, {
          headline: "archivo",
          body: "instrument",
        }),
        cardDesign(
          "Lime card",
          P.inkLime,
          { headline: "archivo", body: "instrument" },
          "acme.example/spring",
        ),
      ],
    },
    picked: { design: 3, copy: 0 },
  },
  {
    title: "Hiring a product designer",
    brand: "Acme",
    brief:
      "We hire a product designer in Tallinn or remote in the EU. Small team, real ownership, fair pay, four-day weeks in summer.",
    link: "https://acme.example/jobs/designer",
    designs: [
      cardDesign(
        "Navy and sand",
        P.sandNavy,
        { headline: "dm-serif", body: "instrument" },
        "acme.example/jobs",
      ),
      posterDesign(
        "Tomato poster",
        P.tomato,
        { headline: "bricolage", body: "instrument" },
        false,
      ),
    ],
    copies: [
      {
        kicker: "Acme is hiring",
        headline: "We're hiring\na designer",
        body: "Tallinn or remote in the EU. Small team, real ownership, fair pay.",
        cta: "Apply now",
      },
      {
        kicker: "Acme is hiring",
        headline: "Four-day weeks\nin summer",
        body: "Product designer at Acme. Real ownership, fair pay, no politics.",
        cta: "Read more",
      },
    ],
    picked: { design: 0, copy: 0 },
  },
  {
    title: "Winter tyre change at your door",
    brand: "Tyrely",
    brief:
      "Tyrely changes car tyres at your home or office. Book online in one minute. Prices from 39 €. First snow is expected next week.",
    link: "https://tyrely.example/book",
    designs: [
      cardDesign(
        "Snow card",
        P.snow,
        { headline: "archivo", body: "instrument" },
        "Book online · tyrely.example",
      ),
      posterDesign(
        "Night drive",
        P.night,
        { headline: "unbounded", body: "instrument" },
        false,
      ),
    ],
    copies: [
      {
        kicker: "First snow is next week.",
        headline: "Winter tyres,\nat your door",
        body: "We come to your home or office. Book online in one minute.",
        cta: "Skip the garage queue.",
      },
      {
        kicker: "Tyrely",
        headline: "No garage.\nNo queue.",
        body: "A mobile tyre change from 39 €. Book in one minute.",
        cta: "See free times",
      },
    ],
  },
  {
    title: "Black Friday: 3 months free",
    brand: "Acme",
    brief:
      "Black Friday only: start any Acme plan today and pay nothing until March. No card needed.",
    link: "https://acme.example/black-friday",
    designs: [
      posterDesign("All black", P.black, {
        headline: "archivo",
        body: "instrument",
      }),
      frameDesign("Black and gold", P.gold, {
        headline: "dm-serif",
        body: "instrument",
      }),
    ],
    copies: [
      {
        kicker: "Black Friday",
        headline: "3 months free",
        body: "Black Friday only. Any plan, no card needed.",
        cta: "Get 3 months",
      },
      {
        kicker: "Black Friday",
        headline: "Pay nothing until March",
        body: "Start any Acme plan today. Black Friday only.",
        cta: "Start free",
      },
    ],
  },
];
