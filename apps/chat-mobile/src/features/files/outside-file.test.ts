import { expect, it } from "vitest";
import { outsideFileOf } from "~/features/files/outside-file";

const base = "https://chat.soroi.dev";
const path = "/api/bridges/files/0b1f4c52-7d0a-4a55-9a43-3c1f5f6d7e88/0";

it("knows a file of an outside message, and only on the own server", () => {
  expect(outsideFileOf(base, base + path)).toEqual({
    id: "0b1f4c52-7d0a-4a55-9a43-3c1f5f6d7e88-0",
    path,
  });
  for (const href of [
    `https://chat.soroi.dev.evil.test${path}`,
    `https://evil.test${path}`,
    `${base}${path}/../../../files`,
    `${base}/c/general`,
  ])
    expect(outsideFileOf(base, href)).toBeNull();
});
