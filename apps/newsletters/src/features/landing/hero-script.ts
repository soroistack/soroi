import {
  gujiMail,
  holidayMail,
  wholesaleMail,
} from "~/features/landing/demo-mails";

export const demoAsks = [
  {
    id: "guji",
    ask: "The Guji beans are back. Make a newsletter about them.",
    subject: "New beans from Guji",
    html: gujiMail,
    group: "Everybody",
    total: 204,
    people: [
      "grete.saar@kodupost.ee",
      "peeter.magi@kodupost.ee",
      "sofia.kivi@kodupost.ee",
      "kohvik.ruut@kodupost.ee",
      "liis.pihlak@kodupost.ee",
    ],
    leftOut: { address: "andres.lepp@kodupost.ee", why: "Unsubscribed" },
  },
  {
    id: "holiday",
    ask: "We close from 23 to 30 January. Tell the subscribers.",
    subject: "Closed for a week in January",
    html: holidayMail,
    group: "subscription",
    total: 49,
    people: [
      "peeter.magi@kodupost.ee",
      "liis.pihlak@kodupost.ee",
      "tauri.aas@kodupost.ee",
      "helena.rand@kodupost.ee",
      "jaan.sepp@kodupost.ee",
    ],
    leftOut: { address: "merle.kuusk@kodupost.ee", why: "No consent" },
  },
  {
    id: "wholesale",
    ask: "Wholesale prices go up in December. Write to the cafes.",
    subject: "Wholesale prices from December",
    html: wholesaleMail,
    group: "cafe",
    total: 23,
    people: [
      "kohvik.ruut@kodupost.ee",
      "sadama.kohvik@kodupost.ee",
      "pagar.tamme@kodupost.ee",
      "kohvik.aas@kodupost.ee",
      "raamatukohvik@kodupost.ee",
    ],
    leftOut: { address: "vana.kohvik@kodupost.ee", why: "Bounced" },
  },
];
export type DemoAsk = (typeof demoAsks)[number];

const ROWS = 5;

export const heroFrames = [
  { ms: 900, isDesigned: false, isPressed: false, isSent: false, arrived: 0 },
  { ms: 2200, isDesigned: true, isPressed: false, isSent: false, arrived: 0 },
  { ms: 250, isDesigned: true, isPressed: true, isSent: false, arrived: 0 },
  { ms: 800, isDesigned: true, isPressed: false, isSent: true, arrived: 0 },
  ...Array.from({ length: ROWS }, (_, row) => ({
    ms: row === ROWS - 1 ? 0 : 220,
    isDesigned: true,
    isPressed: false,
    isSent: true,
    arrived: row + 1,
  })),
];
export const PRESS_FRAME = 2;
