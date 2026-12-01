import type { CopyDraft } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { LanguageInput } from "~/features/languages/language";

// Hand-made example posts for local testing without an AI agent. The brands are fictional.

type Colors = [
  background: string,
  background2: string | null,
  ink: string,
  accent: string,
  accentInk: string,
];

function d(
  name: string,
  look: Pick<
    DesignSpec,
    "layout" | "font" | "align" | "size" | "uppercase" | "decor"
  >,
  [background, background2, ink, accent, accentInk]: Colors,
): DesignSpec {
  return { name, ...look, background, background2, ink, accent, accentInk };
}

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
    "Use the card layout. The second headline line names the benefit. End every post with the footer.",
};

export const EXAMPLES: Example[] = [
  {
    title: "Why freelancers pick Acme",
    brand: "Acme",
    brief:
      "Three reasons freelancers switch to Acme: invoices in two minutes, automatic reminders for late payers, and taxes ready at year end.",
    link: "https://acme.example/why",
    inLanguage: true,
    designs: [
      d(
        "House card",
        {
          layout: "card",
          font: "sofia-condensed",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "none",
        },
        ["#eef1ec", null, "#13201b", "#0a7d55", "#ffffff"],
      ),
      d(
        "Dark card",
        {
          layout: "card",
          font: "sofia-condensed",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "none",
        },
        ["#13201b", null, "#ffffff", "#0a7d55", "#ffffff"],
      ),
      d(
        "House poster",
        {
          layout: "poster",
          font: "sofia-condensed",
          align: "left",
          size: "xl",
          uppercase: false,
          decor: "circle",
        },
        ["#eef1ec", null, "#13201b", "#0a7d55", "#ffffff"],
      ),
    ],
    copies: [
      {
        kicker: "Three reasons, briefly:",
        headline: "Why freelancers\npick Acme",
        body: "",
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
      d(
        "Ink and lime",
        {
          layout: "poster",
          font: "archivo",
          align: "left",
          size: "xl",
          uppercase: true,
          decor: "stripes",
        },
        ["#111412", null, "#f4f1ea", "#d7ff3f", "#111412"],
      ),
      d(
        "Cream serif",
        {
          layout: "frame",
          font: "fraunces",
          align: "center",
          size: "l",
          uppercase: false,
          decor: "none",
        },
        ["#f3ede2", null, "#1d1a16", "#e8462e", "#fff7ee"],
      ),
      d(
        "Mint split",
        {
          layout: "split",
          font: "bricolage",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "circle",
        },
        ["#dff1ec", null, "#083b3a", "#0a7d71", "#ffffff"],
      ),
      d(
        "Signal yellow",
        {
          layout: "stack",
          font: "space-grotesk",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "corner",
        },
        ["#ffd23f", null, "#1a1a1a", "#1a1a1a", "#ffd23f"],
      ),
    ],
    copies: [
      {
        headline: "20% off every plan",
        body: "Acme sends your invoices on time, every month. Spring prices until April 30.",
        cta: "Claim 20% off",
      },
      {
        headline: "Get paid faster this spring",
        body: "Invoices that chase late payers for you. 20% off until April 30.",
        cta: "Start free",
      },
      {
        headline: "Stop chasing invoices",
        body: "Acme reminds your clients, so you don't have to. Now 20% off.",
        cta: "Try Acme",
      },
      {
        headline: "Two minutes to your first invoice",
        body: "No card needed. Spring sale: 20% off every plan until April 30.",
        cta: "Sign up",
      },
    ],
    variants: {
      from: 0,
      instruction: "more lime, less black",
      designs: [
        d(
          "Lime field",
          {
            layout: "poster",
            font: "archivo",
            align: "left",
            size: "xl",
            uppercase: true,
            decor: "grid",
          },
          ["#d7ff3f", null, "#111412", "#111412", "#d7ff3f"],
        ),
        d(
          "Ink circle",
          {
            layout: "poster",
            font: "archivo",
            align: "left",
            size: "xl",
            uppercase: true,
            decor: "circle",
          },
          ["#111412", null, "#f4f1ea", "#d7ff3f", "#111412"],
        ),
        d(
          "Lime stack",
          {
            layout: "stack",
            font: "archivo",
            align: "left",
            size: "xl",
            uppercase: true,
            decor: "stripes",
          },
          ["#1b2a10", "#111412", "#f4f1ea", "#d7ff3f", "#111412"],
        ),
      ],
    },
    picked: { design: 4, copy: 0 },
  },
  {
    title: "Hiring a product designer",
    brand: "Acme",
    brief:
      "We hire a product designer in Tallinn or remote in the EU. Small team, real ownership, fair pay, four-day weeks in summer.",
    link: "https://acme.example/jobs/designer",
    designs: [
      d(
        "Navy and sand",
        {
          layout: "stack",
          font: "dm-serif",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "corner",
        },
        ["#efe3cf", null, "#18233b", "#18233b", "#efe3cf"],
      ),
      d(
        "Tomato poster",
        {
          layout: "poster",
          font: "bricolage",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "circle",
        },
        ["#e8462e", null, "#fff7ee", "#fff7ee", "#e8462e"],
      ),
      d(
        "Grid paper",
        {
          layout: "frame",
          font: "space-grotesk",
          align: "center",
          size: "m",
          uppercase: false,
          decor: "grid",
        },
        ["#f6f6f2", null, "#151515", "#2f5bea", "#ffffff"],
      ),
      d(
        "Forest split",
        {
          layout: "split",
          font: "fraunces",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "stripes",
        },
        ["#0f3d2e", null, "#eaf5ec", "#f2c14e", "#0f3d2e"],
      ),
    ],
    copies: [
      {
        headline: "We're hiring a product designer",
        body: "Tallinn or remote in the EU. Small team, real ownership, fair pay.",
        cta: "Apply now",
      },
      {
        headline: "Design the tool freelancers open every day",
        body: "Own the product end to end, from research to pixels.",
        cta: "See the role",
      },
      {
        headline: "Small team. Big screens to design.",
        body: "Join Acme as our second designer. Tallinn or remote.",
        cta: "Apply",
      },
      {
        headline: "Four-day weeks in summer",
        body: "Product designer at Acme. Real ownership, fair pay, no politics.",
        cta: "Read more",
      },
    ],
    picked: { design: 0, copy: 1 },
  },
  {
    title: "Winter tyre change at your door",
    brand: "Tyrely",
    brief:
      "Tyrely changes car tyres at your home or office. Book online in one minute. Prices from 39 €. First snow is expected next week.",
    link: "https://tyrely.example/book",
    designs: [
      d(
        "Snow and orange",
        {
          layout: "stack",
          font: "archivo",
          align: "left",
          size: "xl",
          uppercase: true,
          decor: "corner",
        },
        ["#eef3f7", null, "#0d2236", "#ff6a3d", "#ffffff"],
      ),
      d(
        "Night drive",
        {
          layout: "poster",
          font: "unbounded",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "circle",
        },
        ["#0b1320", "#1c2b45", "#eef3f7", "#ffb000", "#0b1320"],
      ),
      d(
        "Road stripes",
        {
          layout: "split",
          font: "space-grotesk",
          align: "left",
          size: "l",
          uppercase: true,
          decor: "stripes",
        },
        ["#1a1a1a", null, "#f5f5f0", "#ffd23f", "#1a1a1a"],
      ),
      d(
        "Frosty serif",
        {
          layout: "frame",
          font: "fraunces",
          align: "center",
          size: "l",
          uppercase: false,
          decor: "none",
        },
        ["#e4eef5", null, "#0d2236", "#0d2236", "#e4eef5"],
      ),
    ],
    copies: [
      {
        headline: "Winter tyres, changed at your door",
        body: "We come to your home or office. Book online in one minute.",
        cta: "Book a time",
      },
      {
        headline: "First snow is next week",
        body: "Skip the garage queue. We change your tyres where you park.",
        cta: "Book now",
      },
      {
        headline: "No garage. No queue.",
        body: "A mobile tyre change from 39 €. Book in one minute.",
        cta: "See free times",
      },
      {
        headline: "Stay at your desk. We do the tyres.",
        body: "Our van comes to your office car park.",
        cta: "Book online",
      },
    ],
  },
  {
    title: "Webinar: get paid on time",
    brand: "Acme",
    brief:
      "Free 45-minute webinar for freelancers on March 12 at 14:00 CET: invoices, reminders and late payers. Live Q&A with Acme's founder.",
    link: "https://acme.example/webinar",
    designs: [
      d(
        "Plum stage",
        {
          layout: "poster",
          font: "unbounded",
          align: "left",
          size: "l",
          uppercase: false,
          decor: "circle",
        },
        ["#2a1530", "#4a1f45", "#fbe9f1", "#ff8fb1", "#2a1530"],
      ),
      d(
        "Calendar paper",
        {
          layout: "frame",
          font: "dm-serif",
          align: "center",
          size: "l",
          uppercase: false,
          decor: "grid",
        },
        ["#fbf7ef", null, "#1d1a16", "#e8462e", "#ffffff"],
      ),
      d(
        "Teal split",
        {
          layout: "split",
          font: "bricolage",
          align: "left",
          size: "m",
          uppercase: false,
          decor: "corner",
        },
        ["#083b3a", null, "#e0f2ee", "#9be7d6", "#083b3a"],
      ),
    ],
    copies: [
      {
        headline: "Free webinar: get paid on time",
        body: "March 12, 14:00 CET. 45 minutes with live Q&A.",
        cta: "Save a seat",
      },
      {
        headline: "Late payers? Let's fix that.",
        body: "A 45-minute webinar for freelancers on March 12.",
        cta: "Join free",
      },
      {
        headline: "Invoices, reminders, late payers",
        body: "One live hour with Acme's founder. March 12.",
        cta: "Register",
      },
    ],
    variants: {
      from: 0,
      instruction: "calmer",
      designs: [
        d(
          "Plum calm",
          {
            layout: "stack",
            font: "unbounded",
            align: "left",
            size: "m",
            uppercase: false,
            decor: "none",
          },
          ["#2a1530", null, "#fbe9f1", "#ff8fb1", "#2a1530"],
        ),
        d(
          "Plum frame",
          {
            layout: "frame",
            font: "fraunces",
            align: "center",
            size: "m",
            uppercase: false,
            decor: "none",
          },
          ["#2a1530", null, "#fbe9f1", "#ff8fb1", "#2a1530"],
        ),
        d(
          "Rose paper",
          {
            layout: "stack",
            font: "fraunces",
            align: "left",
            size: "l",
            uppercase: false,
            decor: "corner",
          },
          ["#fbe9f1", null, "#2a1530", "#2a1530", "#fbe9f1"],
        ),
      ],
    },
    picked: { design: 4, copy: 0 },
  },
  {
    title: "Black Friday: 3 months free",
    brand: "Acme",
    brief:
      "Black Friday only: start any Acme plan today and pay nothing until March. No card needed.",
    link: "https://acme.example/black-friday",
    designs: [
      d(
        "All black",
        {
          layout: "poster",
          font: "archivo",
          align: "left",
          size: "xl",
          uppercase: true,
          decor: "stripes",
        },
        ["#0a0a0a", null, "#ffffff", "#ff3b30", "#ffffff"],
      ),
      d(
        "Black and gold",
        {
          layout: "frame",
          font: "dm-serif",
          align: "center",
          size: "xl",
          uppercase: false,
          decor: "none",
        },
        ["#0a0a0a", null, "#f3e6c4", "#c9a54a", "#0a0a0a"],
      ),
      d(
        "Red alert",
        {
          layout: "stack",
          font: "space-grotesk",
          align: "left",
          size: "xl",
          uppercase: true,
          decor: "grid",
        },
        ["#e5261c", null, "#ffffff", "#0a0a0a", "#ffffff"],
      ),
      d(
        "Black split",
        {
          layout: "split",
          font: "bricolage",
          align: "left",
          size: "xl",
          uppercase: false,
          decor: "circle",
        },
        ["#0a0a0a", null, "#ffffff", "#d7ff3f", "#0a0a0a"],
      ),
    ],
    copies: [
      {
        headline: "3 months free",
        body: "Black Friday only. Any plan, no card needed.",
        cta: "Get 3 months",
      },
      {
        headline: "Pay nothing until March",
        body: "Start any Acme plan today. Black Friday only.",
        cta: "Start free",
      },
      {
        headline: "Your invoices, free until March",
        body: "Black Friday: 3 months of Acme on us.",
        cta: "Claim it",
      },
    ],
  },
];
