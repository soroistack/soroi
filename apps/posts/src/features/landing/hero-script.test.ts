import { expect, test } from "vitest";
import { bunOnCanvas } from "~/features/landing/demo-posts";
import { heroFrames } from "~/features/landing/hero-script";

test("the editor's snapping puts every element of the film where the design has it", () => {
  const { at, placed } = heroFrames.at(-1)!.scene;
  expect([...placed].sort()).toEqual(
    bunOnCanvas.nodes.map((node) => node.id).sort(),
  );
  for (const [id, point] of Object.entries(at)) {
    expect(bunOnCanvas.nodes.find((node) => node.id === id)).toMatchObject(
      point,
    );
  }
});
