import { describe, expect, it } from "vitest";
import { relativeTime } from "~/ui/relative-time";

const now = Date.UTC(2026, 11, 8, 12, 0, 0);
const at = (offsetSeconds: number) => now / 1000 + offsetSeconds;

describe("relativeTime", () => {
  it("counts back from now", () => {
    expect(relativeTime(at(-30), now)).toBe("just now");
    expect(relativeTime(at(-120), now)).toBe("2 minutes ago");
    expect(relativeTime(at(-3 * 86400), now)).toBe("3 days ago");
  });

  it("never shows a time in the future", () => {
    expect(relativeTime(at(90), now)).toBe("just now");
    expect(relativeTime(at(2 * 3600), now)).toBe("just now");
  });
});
