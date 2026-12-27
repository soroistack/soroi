import type { DocNode } from "~/features/documents/doc";
import { bullets, doc, h, p, sized, table } from "~/features/landing/demo-doc";
import plan from "~/features/landing/plan.webp";

// The offer that the film writes, and that the visitor can take along.
export const OFFER_TITLE = "Offer for Kertu Lepik";

export const offer = {
  date: "Rakvere, 8 January 2027",
  heading: "A new stove for your sauna",
  intro:
    "Dear Kertu, this is the price for taking out the old stove in Võsu and building in a new one. The work takes three days.",
  prices: [
    ["Work", "Price"],
    ["Taking out the old stove", "180 €"],
    ["Stove, 16 kW", "1 240 €"],
    ["Chimney and heat shield", "615 €"],
    ["Building in, three days", "870 €"],
    ["Total", "2 905 €"],
  ],
  needsHeading: "What we need from you",
  needs: [
    "The key by Monday at 8:00",
    "An empty washroom",
    "Dry birch for the first fire",
  ],
  termsHeading: "Terms",
  terms:
    "Half is paid before the work starts, and half after the first fire. The stove has a warranty of five years, our work of two. The offer is open until 31 January.",
  placeHeading: "Where the stove goes",
  name: "Jaan Tamm, Tamm Saunas",
};

export const planImage: DocNode = {
  type: "image",
  attrs: {
    src: plan,
    alt: "A drawing of the sauna from above, with the stove in the corner",
    width: 602,
  },
};

const page = (...content: DocNode[]) => sized(doc(...content), 18);

// The same two pages as in the film.
export const offerPages = [
  page(
    p(offer.date, "right"),
    h(1, offer.heading),
    p(offer.intro),
    table(offer.prices),
    h(2, offer.needsHeading),
    bullets(offer.needs),
  ),
  page(
    h(2, offer.termsHeading),
    p(offer.terms),
    h(2, offer.placeHeading),
    planImage,
    p(offer.name),
  ),
];

export const offerDoc = doc(...offerPages.flatMap((part) => part.content!));
