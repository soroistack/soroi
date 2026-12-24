import {
  bold,
  bullets,
  doc,
  h,
  p,
  table,
  text,
} from "~/features/landing/demo-doc";

// The Word file that Rasmus sends. The demo makes a real .docx of it and reads that back.
export const LEASE_NAME = "Lease, Kreutzwaldi 14.docx";

export const lease = doc(
  h(1, "Lease agreement"),
  p([
    text("Liis Tamm", [bold]),
    text(" rents out the flat, "),
    text("Rasmus Kask", [bold]),
    text(" lives in it. Rakvere, 11 January 2027."),
  ]),
  h(2, "The flat"),
  p(
    "Kreutzwaldi 14, flat 6, second floor. Two rooms and a kitchen, 46.3 square metres, with a cellar room and a place for one bicycle.",
  ),
  h(2, "What it costs"),
  table([
    ["Every month", "Amount"],
    ["Rent", "430 €"],
    ["Heating and water, by the meters", "about 95 €"],
    ["Internet", "17.90 €"],
  ]),
  p(
    "Rasmus pays by the 10th of the month. The deposit is one month of rent, and he gets it back within a week after he moves out.",
  ),
  h(2, "What stays in the flat"),
  bullets([
    "Kitchen table and four chairs",
    "Fridge, bought in 2024",
    "Curtains in both rooms",
    "Snow shovel, for the whole house",
  ]),
  h(2, "How long"),
  p(
    "From 1 February 2027, with no end date. Liis tells three months ahead if she needs the flat back. Rasmus tells one month ahead if he wants to leave.",
  ),
  { type: "pageBreak" },
  h(2, "House rules"),
  bullets([
    "Quiet from 22:00 to 7:00",
    "The front door stays locked at night",
    "Each flat clears the snow for one week in turn",
  ]),
  h(2, "Meters on the first day"),
  table([
    ["Meter", "Reading"],
    ["Cold water", "214.6"],
    ["Hot water", "131.2"],
    ["Electricity", "8 407"],
  ]),
  p("Signed in two copies, one for each."),
  table([
    ["Liis Tamm", "Rasmus Kask"],
    ["", ""],
  ]),
);
