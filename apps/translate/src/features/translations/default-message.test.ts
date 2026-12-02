import { describe, expect, it } from "vitest";
import { defaultMessage } from "~/features/translations/translations";

describe("defaultMessage", () => {
  it("names what a change set did when it has no message", () => {
    expect(
      defaultMessage([
        { type: "createKey", key: "gift", description: "" },
        { type: "set", key: "gift", locale: "en", value: "Gift" },
        { type: "set", key: "cta", locale: "en", value: "Buy" },
        { type: "set", key: "cta", locale: "et", value: "Osta" },
        { type: "deleteKey", key: "old" },
      ]),
    ).toBe("Added gift; Deleted old; Changed cta");
    expect(
      defaultMessage(
        ["a", "b", "c", "d", "e"].map((key) => ({
          type: "set" as const,
          key,
          locale: "en",
          value: "x",
        })),
      ),
    ).toBe("Changed a, b, c and 2 more");
  });
});
