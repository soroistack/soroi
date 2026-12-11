import type { Guide } from "~/features/docs/guide-types";
import { browserGuides } from "~/features/docs/guides/browser";
import { fullstackGuides } from "~/features/docs/guides/fullstack";
import { httpGuides } from "~/features/docs/guides/http";
import { phpGuides } from "~/features/docs/guides/php";
import { pythonGuides } from "~/features/docs/guides/python";
import { rustGuides } from "~/features/docs/guides/rust";
import { serverJsGuides } from "~/features/docs/guides/server-js";

export const GUIDES: Guide[] = [
  ...fullstackGuides,
  ...browserGuides,
  ...serverJsGuides,
  ...phpGuides,
  ...pythonGuides,
  ...rustGuides,
  ...httpGuides,
];

export const GUIDE_GROUPS = [...new Set(GUIDES.map((guide) => guide.group))];

export function findGuide(id: string) {
  return GUIDES.find((guide) => guide.id === id);
}

export type GuideValues = {
  dsn: string;
  baseUrl: string;
  project: string;
  key: string;
};

export function fillPlaceholders(text: string, values: GuideValues) {
  return text
    .replaceAll("{DSN}", values.dsn)
    .replaceAll("{BASE_URL}", values.baseUrl)
    .replaceAll("{PROJECT}", values.project)
    .replaceAll("{KEY}", values.key);
}
