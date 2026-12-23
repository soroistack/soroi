import { describe, expect, it } from "vitest";
import { appRedirect } from "~/features/mobile/challenge";

const LOCAL = "soroi.localhost";

describe("appRedirect", () => {
  it("keeps the app scheme, and in local dev Expo Go's address", () => {
    expect(appRedirect("soroitime://connect", LOCAL)).toBe(
      "soroitime://connect",
    );
    expect(appRedirect("exp://10.47.61.106:8081/--/connect", LOCAL)).toBe(
      "exp://10.47.61.106:8081/--/connect",
    );
  });

  it("sends a code only to the app scheme in production", () => {
    for (const value of [
      "soroitime://connect",
      "exp://attacker.example/--/connect",
      "exp://10.47.61.106:8081/--/connect",
    ])
      expect(appRedirect(value, "soroi.dev")).toBe("soroitime://connect");
  });

  it("sends anything else to the app scheme", () => {
    for (const value of [
      "",
      "https://evil.example/connect",
      "soroisplit://connect",
      "exp://host/--/connect?x=1",
      "javascript:alert(1)",
    ])
      expect(appRedirect(value, LOCAL)).toBe("soroitime://connect");
  });
});
