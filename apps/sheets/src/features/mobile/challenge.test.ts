import { describe, expect, it } from "vitest";
import { appRedirect, isChallenge } from "~/features/mobile/challenge";

const LOCAL = "soroi.localhost";

describe("appRedirect", () => {
  it("keeps the app scheme, and in local dev Expo Go's address and Expo web on localhost", () => {
    for (const value of [
      "soroisheets://connect",
      "exp://10.47.61.106:8081/--/connect",
      "http://localhost:8081/connect",
    ])
      expect(appRedirect(value, LOCAL)).toBe(value);
  });

  it("sends a code only to the app scheme in production", () => {
    for (const value of [
      "soroisheets://connect",
      "exp://attacker.example/--/connect",
      "exp://10.47.61.106:8081/--/connect",
      "http://localhost:8081/connect",
    ])
      expect(appRedirect(value, "soroi.dev")).toBe("soroisheets://connect");
  });

  it("sends anything else to the app scheme", () => {
    for (const value of [
      "",
      "https://evil.example/connect",
      "http://localhost.evil.example/connect",
      "http://localhost:8081/connect?x=1",
      "soroitime://connect",
      "exp://host/--/connect?x=1",
      "javascript:alert(1)",
    ])
      expect(appRedirect(value, LOCAL)).toBe("soroisheets://connect");
  });
});

describe("isChallenge", () => {
  it("takes a base64url SHA-256 only", () => {
    expect(isChallenge("a".repeat(43))).toBe(true);
    expect(isChallenge("a".repeat(42))).toBe(false);
    expect(isChallenge(`${"a".repeat(42)}=`)).toBe(false);
  });
});
