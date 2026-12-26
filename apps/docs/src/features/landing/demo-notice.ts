import { doc, h, p, sized } from "~/features/landing/demo-doc";

export const NOTICE_SIZE = 36;

// A notice for the wall. In this size its last lines do not fit on one page.
export const notice = sized(
  doc(
    { ...h(1, "Sauna rules"), attrs: { level: 1, textAlign: "center" } },
    p("Wash before you go in.", "center"),
    p("Sit on a towel.", "center"),
    p("Ask the others before you throw water.", "center"),
    p("Keep the door shut.", "center"),
    p("Swim until 22:00. After that, swim quietly.", "center"),
    p("Phones stay in the washroom.", "center"),
    p("The last one out opens the window.", "center"),
    p("Thank you! Liis and Jaan", "center"),
  ),
  NOTICE_SIZE,
);
