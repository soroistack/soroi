import { describe, expect, it } from "vitest";
import { replacesText } from "~/features/editor/replaces-text";

describe("replacesText", () => {
  it("keeps a new list when the save of the cleared text comes back late", () => {
    expect(
      replacesText({
        value: "",
        previous: "old text",
        typed: "- milk\n- bread",
        focused: true,
      }),
    ).toBe(false);
  });

  it("clears a sent comment while the box has focus", () => {
    expect(
      replacesText({
        value: "",
        previous: "Looks good",
        typed: "Looks good",
        focused: true,
      }),
    ).toBe(true);
  });

  it("takes another member's edit only when nobody types", () => {
    const edit = { value: "- tea", previous: "- milk", typed: "- milk" };
    expect(replacesText({ ...edit, focused: true })).toBe(false);
    expect(replacesText({ ...edit, focused: false })).toBe(true);
  });
});
