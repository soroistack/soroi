import { describe, expect, it } from "vitest";
import { appRedirect, isChallenge } from "~/features/mobile/challenge";

describe("appRedirect", () => {
  it("keeps the app scheme, Expo Go's address and Expo web on localhost", () => {
    for (const value of [
      "soroiphotos://connect",
      "exp://10.47.61.106:8081/--/connect",
      "http://localhost:8081/connect",
    ])
      expect(appRedirect(value)).toBe(value);
  });

  it("sends anything else to the app scheme", () => {
    for (const value of [
      "",
      "https://evil.example/connect",
      "http://localhost.evil.example/connect",
      "http://localhost:8081/connect?x=1",
      "soroisheets://connect",
      "exp://host/--/connect?x=1",
      "javascript:alert(1)",
    ])
      expect(appRedirect(value)).toBe("soroiphotos://connect");
  });
});

describe("isChallenge", () => {
  it("takes a base64url SHA-256 only", () => {
    expect(isChallenge("a".repeat(43))).toBe(true);
    expect(isChallenge("a".repeat(42))).toBe(false);
    expect(isChallenge(`${"a".repeat(42)}=`)).toBe(false);
  });
});
