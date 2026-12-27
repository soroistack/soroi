import type { Annotation } from "~/features/editor/form-annotations";

const field = (
  fieldName: string,
  rect: Annotation["rect"],
  more: Partial<Annotation> = {},
): Annotation => ({
  id: fieldName,
  subtype: "Widget",
  fieldType: "Tx",
  fieldName,
  rect,
  ...more,
});

const box = { fieldType: "Btn", checkBox: true, exportValue: "Yes" };

// The fields of trip.webp, a form from a school. Places are in PDF points.
export const TRIP = { width: 595, height: 420 };
export const tripFields = [
  field("Child", [318, 340, 559, 362]),
  field("Class", [318, 292, 390, 314]),
  field("Allergies", [404, 292, 559, 314]),
  field("Parent", [318, 244, 559, 266]),
  field("Can swim", [318, 211, 332, 225], box),
  field("Walks home alone", [318, 188, 332, 202], box),
];

// The fields of feeding-the-cat.pdf.
export const CAT = { width: 340, height: 420 };
export const catFields = [
  field("Name of the cat", [28, 304, 190, 332]),
  field("Eats at", [202, 304, 312, 332]),
  field("Will say that nobody fed it", [28, 270, 44, 286], box),
  field("Sleeps on the keyboard", [28, 244, 44, 260], box),
];
