import { describe, expect, it } from "vitest";
import { appRedirect } from "~/features/connect/challenge";

describe("appRedirect", () => {
  it("keeps the app scheme and Expo Go's address", () => {
    expect(appRedirect("soroicalendar://connect")).toBe(
      "soroicalendar://connect",
    );
    expect(appRedirect("exp://10.47.61.106:8081/--/connect")).toBe(
      "exp://10.47.61.106:8081/--/connect",
    );
  });

  it("sends anything else to the app scheme", () => {
    for (const value of [
      "",
      "https://evil.example/connect",
      "soroisplit://connect",
      "exp://host/--/connect?x=1",
      "javascript:alert(1)",
    ])
      expect(appRedirect(value)).toBe("soroicalendar://connect");
  });
});
