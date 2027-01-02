import { describe, expect, it } from "vitest";
import { isPhoneRedirect } from "~/features/connect/phone-redirect";

const EXPO_GO = "exp://10.47.61.106:8081/--/connect";

describe("isPhoneRedirect", () => {
  it("takes the app scheme everywhere and Expo Go only with a local server", () => {
    expect(isPhoneRedirect("soroisecrets://connect", "soroi.dev")).toBe(true);
    expect(isPhoneRedirect(EXPO_GO, "soroi.localhost")).toBe(true);
    expect(isPhoneRedirect(EXPO_GO, "soroi.dev")).toBe(false);
    expect(
      isPhoneRedirect("exp://attacker.example/--/connect", "soroi.dev"),
    ).toBe(false);
  });
});
