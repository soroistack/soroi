import type { FieldValue } from "~/features/editing/edit-plan";
import type { PageViewport } from "~/features/viewer/pdfjs";

// The parts of pdf.js annotation data the editor reads.
export type Annotation = {
  id: string;
  subtype: string;
  rect: [number, number, number, number];
  fieldName?: string;
  fieldType?: string;
  fieldValue?: string | string[];
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
  exportValue?: string;
  buttonValue?: string;
  options?: { exportValue: string; displayValue: string }[];
  multiSelect?: boolean;
  multiLine?: boolean;
  readOnly?: boolean;
  hidden?: boolean;
  maxLen?: number;
  contentsObj?: { str?: string };
};

export function boxOf(viewport: PageViewport, rect: Annotation["rect"]) {
  const [x1, y1] = viewport.convertToViewportPoint(
    rect[0],
    rect[1],
  ) as number[];
  const [x2, y2] = viewport.convertToViewportPoint(
    rect[2],
    rect[3],
  ) as number[];
  return {
    left: Math.min(x1!, x2!),
    top: Math.min(y1!, y2!),
    width: Math.abs(x2! - x1!),
    height: Math.abs(y2! - y1!),
  };
}

export type Box = ReturnType<typeof boxOf>;

/** The value a field has in the PDF, in the form the plan keeps it. */
export function initialValue(annotation: Annotation): FieldValue {
  if (annotation.checkBox)
    return (
      annotation.fieldValue !== undefined &&
      annotation.fieldValue !== "Off" &&
      annotation.fieldValue === annotation.exportValue
    );
  if (annotation.radioButton) return String(annotation.fieldValue ?? "");
  if (annotation.multiSelect)
    return Array.isArray(annotation.fieldValue)
      ? annotation.fieldValue
      : annotation.fieldValue
        ? [annotation.fieldValue]
        : [];
  return Array.isArray(annotation.fieldValue)
    ? (annotation.fieldValue[0] ?? "")
    : (annotation.fieldValue ?? "");
}
