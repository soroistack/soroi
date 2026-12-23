import type { TextItem } from "~/features/editing/page-text";
import type { Source } from "~/features/editor/editor-context";
import type { PDFDocumentProxy } from "~/features/viewer/pdfjs";
import { BASE } from "~/features/editing/edit-plan";
import leaseText from "~/features/landing/lease-text.json";
import page1 from "~/features/landing/pages/contract-1.webp";
import page2 from "~/features/landing/pages/contract-2.webp";
import page3 from "~/features/landing/pages/contract-3.webp";
import page4 from "~/features/landing/pages/contract-4.webp";
import page5 from "~/features/landing/pages/contract-5.webp";

export const LEASE = { width: 595, height: 842 };
export const leasePages = [page1, page2, page3, page4, page5];

// The lease with the text that pdf.js read from it, so the search of the app runs without pdf.js.
const doc = {
  getPage: (number: number) =>
    Promise.resolve({
      getTextContent: () =>
        Promise.resolve({ items: leaseText[number - 1] as TextItem[] }),
    }),
} as unknown as PDFDocumentProxy;

export const leaseSources: Record<string, Source> = {
  [BASE]: {
    id: BASE,
    key: "landing-lease",
    name: "Lease, Kopli 52",
    doc,
    load: () => Promise.reject(new Error("The demo has no file.")),
  },
};
