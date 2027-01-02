import { expect, test } from "vitest";
import { FORMATS } from "~/features/export/formats";
import { bunCopies } from "~/features/landing/demo-posts";
import { heroFrames } from "~/features/landing/hero-script";

test("the film ends with Mari's headline on the picked design, in every size", () => {
  expect(heroFrames.at(-1)!.scene).toMatchObject({
    designs: 3,
    picked: true,
    headline: bunCopies[0]!.headline,
    sizes: FORMATS.length,
    zipped: true,
  });
});
