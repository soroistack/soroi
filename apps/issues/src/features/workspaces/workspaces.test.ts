import { describe, expect, test } from "vitest";
import {
  teamKeyFromName,
  teamKeySchema,
} from "~/features/workspaces/workspaces";

describe("teamKeyFromName", () => {
  test("takes three letters of one word", () => {
    expect(teamKeyFromName("Webshop")).toBe("WEB");
  });

  test("takes initials of several words", () => {
    expect(teamKeyFromName("Acme platform team")).toBe("APT");
  });

  test("drops accents and symbols", () => {
    expect(teamKeyFromName("Ärimees & co")).toBe("AC");
  });

  test("never returns an empty key", () => {
    expect(teamKeyFromName("!!!")).toBe("KB");
    expect(teamKeyFromName("")).toBe("KB");
  });

  test("caps the key at five letters", () => {
    expect(teamKeyFromName("a b c d e f g")).toBe("ABCDE");
  });
});

describe("teamKeySchema", () => {
  test("upper-cases a valid key", () => {
    expect(teamKeySchema.parse(" web ")).toBe("WEB");
  });

  test("refuses keys that start with a digit or are too long", () => {
    expect(teamKeySchema.safeParse("1AB").success).toBe(false);
    expect(teamKeySchema.safeParse("ABCDEF").success).toBe(false);
    expect(teamKeySchema.safeParse("A-B").success).toBe(false);
  });
});
