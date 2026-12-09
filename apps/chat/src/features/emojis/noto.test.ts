import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { notoAnimates, notoKey, notoUrl } from "~/features/emojis/noto";
import unicodeEmojis from "~/features/emojis/unicode-emojis.json";

const PUBLIC = fileURLToPath(new URL("../../../public", import.meta.url));

describe("notoKey", () => {
  it("joins code points in hex without U+FE0F", () => {
    expect(notoKey("😂")).toBe("1f602");
    expect(notoKey("❤️")).toBe("2764");
    expect(notoKey("👩‍💻")).toBe("1f469_200d_1f4bb");
  });

  it("pads short code points to 4 digits", () => {
    expect(notoKey("©️")).toBe("00a9");
    expect(notoKey("#️⃣")).toBe("0023_20e3");
  });

  it("names flags by their regional letters", () => {
    expect(notoKey("🇪🇪")).toBe("1f1ea_1f1ea");
  });
});

describe("notoUrl", () => {
  it("gives the animated file only when there is one", () => {
    expect(notoAnimates("😂")).toBe(true);
    expect(notoUrl("😂", true)).toBe("/emoji/noto-17/a/1f602.webp");
    expect(notoUrl("😂")).toBe("/emoji/noto-17/s/1f602.webp");
    expect(notoAnimates("🇪🇪")).toBe(false);
    expect(notoUrl("🇪🇪", true)).toBe("/emoji/noto-17/s/1f1ea_1f1ea.webp");
  });

  it("has an image for every emoji in the picker", () => {
    const missing = (unicodeEmojis as [string, ...unknown[]][])
      .map(([emoji]) => emoji)
      .filter((emoji) => !existsSync(PUBLIC + notoUrl(emoji)));
    expect(missing).toEqual([]);
  });
});
