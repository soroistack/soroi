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

// The fields of trip.webp, a consent form from a school. Places are in PDF points.
export const TRIP = { width: 595, height: 420 };
export const tripFields = [
  field("Child", [318, 340, 559, 362]),
  field("Class", [318, 292, 390, 314]),
  field("Allergies", [404, 292, 559, 314]),
  field("Parent", [318, 244, 559, 266]),
  field("Can swim", [318, 211, 332, 225], box),
  field("Walks home alone", [318, 188, 332, 202], box),
];

// The fields of promise.pdf.
export const PROMISE = { width: 340, height: 420 };
export const promiseFields = [
  field("Name", [28, 292, 312, 322]),
  field("Looked for a pen", [28, 212, 44, 228], box),
  field("Not later either", [28, 182, 44, 198], box),
];
