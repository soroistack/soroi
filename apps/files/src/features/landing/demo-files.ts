import { appUrl } from "@soroi/suite/urls";
import cabinet from "~/features/landing/files/cabinet.webp";
import planHob from "~/features/landing/files/plan-hob.webp";
import planSink from "~/features/landing/files/plan-sink.webp";
import samples from "~/features/landing/files/samples.webp";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export type DemoFile = {
  name: string;
  mime: string;
  size: number;
  src?: string;
};

// The preview fetches a text file, so the demo texts have a data URL.
function textFile(name: string, mime: string, text: string): DemoFile {
  return {
    name,
    mime,
    size: new Blob([text]).size,
    src: `data:${mime};charset=utf-8,${encodeURIComponent(text)}`,
  };
}

const KB = 1024;
const MB = KB * KB;

export const plan: DemoFile = {
  name: "Floor plan.png",
  mime: "image/png",
  size: 1.24 * MB,
  src: planHob,
};

export const newPlan: DemoFile = { ...plan, size: 1.31 * MB, src: planSink };

const sheet = textFile(
  "Measurements.csv",
  "text/csv",
  `wall,length_cm,what is on it
north,410,"window, 140 wide, sill at 92"
east,300,"fridge, socket at 30"
south,410,"door, 80 wide, opens inwards"
west,300,"water and drain, 145 from the north corner"
ceiling,264,"263 above the fridge"
`,
);

const list = textFile(
  "What we want.txt",
  "text/plain",
  `Oak worktop, oiled. Jaan wants it thick.

Drawers under the counter, not cupboards. Nobody
in this family can reach the back of a cupboard.

One open shelf for the blue plates.

The socket next to the fridge has to stay. It is
the only one in the room that has always worked.

Mari
`,
);

const quote: DemoFile = {
  name: "Quote, oak worktop.pdf",
  mime: "application/pdf",
  size: 214 * KB,
};

const sketch: DemoFile = {
  name: "Corner cabinet.jpg",
  mime: "image/jpeg",
  size: 2.6 * MB,
  src: cabinet,
};

const oak: DemoFile = {
  name: "Oak samples.jpg",
  mime: "image/jpeg",
  size: 3.8 * MB,
  src: samples,
};

// Mari's folder, and what the carpenter puts into it.
export const sentFiles = [plan, sheet, list];
export const addedFiles = [quote, sketch, oak];

export const openFiles = [sketch, oak, sheet, list];

export function linkUrl(token: string) {
  return appUrl("files", SOROI_DOMAIN, `/s/${token}`);
}

export const DEMO_TOKEN = "vT3qH0mKx9Rk2wLzB7eYdA";
