import type { CopyInput } from "~/features/copies/copy";
import type { BlockId } from "~/features/designs/adjust";
import type { DesignSpec } from "~/features/designs/spec";

// The blocks a design shows, in reading order. The editor lists them so hidden ones stay reachable.
export function blocksFor(spec: DesignSpec, copy: CopyInput | null): BlockId[] {
  const blocks: BlockId[] = ["kicker", "headline"];
  if (spec.layout === "card") blocks.push("card");
  else if (copy?.body) blocks.push("body");
  blocks.push("cta");
  if (spec.decor !== "none" && spec.layout !== "card") blocks.push("decor");
  return blocks;
}

export type TextBlock = "kicker" | "headline" | "body" | "cta";

export function isTextBlock(block: BlockId): block is TextBlock {
  return (
    block === "kicker" ||
    block === "headline" ||
    block === "body" ||
    block === "cta"
  );
}
