import { describe, expect, it } from "vitest";
import {
  addNode,
  duplicateNodes,
  moveLayer,
  removeNodes,
} from "~/features/designs/editor-ops";
import { framesFor, withFrames } from "~/features/designs/layout";
import {
  cardDesign,
  LANGUAGE_FONTS,
  LANGUAGE_PALETTE,
} from "~/features/designs/samples";
import { designSpecSchema } from "~/features/designs/spec";

const spec = cardDesign("Card", LANGUAGE_PALETTE, LANGUAGE_FONTS);
const story = { id: "instagram-story", width: 1080, height: 1920 };

describe("editor operations", () => {
  it("adds an element on top with a new id", () => {
    const { spec: next, id } = addNode(spec, "ellipse");
    expect(next.nodes.at(-1)?.id).toBe(id);
    expect(spec.nodes.some((node) => node.id === id)).toBe(false);
    expect(designSpecSchema.safeParse(next).success).toBe(true);
  });

  it("duplicates elements with their own frames in adjusted sizes", () => {
    const first = spec.nodes[0]!.id;
    const adjusted = withFrames(spec, story.id, {
      [first]: { x: 10, y: 20, w: 300, h: 100 },
    });
    const { spec: next, ids } = duplicateNodes(adjusted, [first]);
    expect(ids).toHaveLength(1);
    const frames = framesFor(next, story);
    expect(frames[ids[0]!]).toMatchObject({ x: 34, y: 44 });
  });

  it("removes elements and their frames in every size", () => {
    const first = spec.nodes[0]!.id;
    const adjusted = withFrames(spec, story.id, {
      [first]: { x: 10, y: 20, w: 300, h: 100 },
    });
    const next = removeNodes(adjusted, [first]);
    expect(next.nodes.some((node) => node.id === first)).toBe(false);
    expect(next.sizes[story.id]?.[first]).toBeUndefined();
  });

  it("moves a layer one step and stops at the ends", () => {
    const [bottom, second] = spec.nodes;
    const up = moveLayer(spec, bottom!.id, 1);
    expect(up.nodes[1]!.id).toBe(bottom!.id);
    expect(up.nodes[0]!.id).toBe(second!.id);
    expect(moveLayer(spec, bottom!.id, -1).nodes).toEqual(spec.nodes);
  });
});
