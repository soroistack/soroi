import { expect, it } from "vitest";
import { KEY_IDS, keyInfo, pressName } from "~/features/shortcuts/keys";

const press = (key: string, held: Partial<KeyboardEvent> = {}) =>
  pressName({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...held,
  });

it("names a press the same on every keyboard", () => {
  expect(press("e")).toBe("e");
  // Caps Lock gives a capital without Shift.
  expect(press("E")).toBe("e");
  expect(press("E", { shiftKey: true })).toBe("shift+e");
  expect(press("#", { shiftKey: true })).toBe("#");
  expect(press("Enter", { metaKey: true, shiftKey: true })).toBe(
    "mod+shift+Enter",
  );
  expect(press("Shift", { shiftKey: true })).toBeNull();
});

it("gives one key only one meaning on a page", () => {
  const pages = [
    ["In a list", "Mail, picked or open"],
    ["An open mail", "Mail, picked or open", "Writing"],
    ["Settings"],
  ];
  for (const page of pages) {
    const keys = KEY_IDS.map(keyInfo)
      .filter(({ group }) => ["Anywhere", "Go to", ...page].includes(group))
      .flatMap((info) => info.keys);
    expect(keys.filter((item, at) => keys.indexOf(item) !== at)).toEqual([]);
  }
});
