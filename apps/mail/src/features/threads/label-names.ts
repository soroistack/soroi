import type { LabelView } from "~/features/threads/server/service";

export const sameName = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

export const labelNames = (labels: LabelView[]) =>
  labels
    .map((label) => label.name)
    .filter(
      (name, index, all) =>
        all.findIndex((other) => sameName(other, name)) === index,
    );
