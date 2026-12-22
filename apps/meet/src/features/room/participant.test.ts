import { describe, expect, it } from "vitest";
import { guestOf, initialsOf } from "~/features/room/participant";

describe("participants", () => {
  it("reads the guest flag from the token metadata", () => {
    expect(guestOf(JSON.stringify({ guest: true }))).toBe(true);
    expect(guestOf(JSON.stringify({ guest: false }))).toBe(false);
    expect(guestOf("not json")).toBe(false);
    expect(guestOf(undefined)).toBe(false);
  });

  it("makes initials from a name", () => {
    expect(initialsOf("Mari Maasikas")).toBe("MM");
    expect(initialsOf("  ann ")).toBe("A");
    expect(initialsOf("")).toBe("?");
  });
});
