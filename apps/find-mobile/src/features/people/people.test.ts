import { describe, expect, it } from "vitest";
import { ago, initials, radius, stayed } from "~/features/people/format";
import { inviteCode } from "~/features/people/invite-code";

const NOON = new Date(2026, 11, 10, 12, 0).getTime();
const MIN = 60_000;

describe("format", () => {
  it("says how old a fix is", () => {
    expect(ago(NOON - 20_000, NOON)).toBe("now");
    expect(ago(NOON - 4 * MIN, NOON)).toBe("4 min ago");
    expect(ago(NOON - 150 * MIN, NOON)).toBe("2 h ago");
    expect(ago(new Date(2026, 11, 9, 18, 20).getTime(), NOON)).toBe(
      "yesterday 18:20",
    );
    expect(ago(new Date(2026, 11, 3, 9, 5).getTime(), NOON)).toBe(
      "3 Dec 09:05",
    );
  });

  it("says since when someone stays on one spot", () => {
    expect(stayed(NOON - 5 * MIN, NOON)).toBeNull();
    expect(stayed(new Date(2026, 11, 10, 9, 12).getTime(), NOON)).toBe(
      "here since 09:12",
    );
  });

  it("makes initials and accuracy texts", () => {
    expect(initials("Mari Maasikas")).toBe("MM");
    expect(initials("jaan.tamm@soroi.dev")).toBe("JT");
    expect(initials("Kati")).toBe("KA");
    expect(radius(32.4)).toBe("±32 m");
    expect(radius(2400)).toBe("±2.4 km");
  });
});

describe("inviteCode", () => {
  const code = "AbCdEfGhIjKlMnOpQrStUvWx";
  it("reads links and bare codes", () => {
    expect(inviteCode(`https://map.soroi.dev/share/${code}`)).toBe(code);
    expect(
      inviteCode(`See where I am: https://map.soroi.dev/share/${code}`),
    ).toBe(code);
    expect(inviteCode(` ${code} `)).toBe(code);
    expect(inviteCode("hello")).toBeNull();
  });
});
