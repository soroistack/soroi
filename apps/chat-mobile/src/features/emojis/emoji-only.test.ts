import { expect, it } from "vitest";
import { countOnlyEmojis } from "~/features/emojis/emoji-only";

it("counts emojis as people see them", () => {
  expect(countOnlyEmojis("👍🏽 👨‍👩‍👧 🇪🇪 ❤️ 1️⃣")).toBe(5);
  expect(countOnlyEmojis("  ")).toBe(0);
  expect(countOnlyEmojis("👍 ok")).toBeNull();
  expect(countOnlyEmojis("12")).toBeNull();
});
