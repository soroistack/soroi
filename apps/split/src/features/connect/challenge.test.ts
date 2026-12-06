import { describe, expect, it } from "vitest";
import { appRedirect, desktopPort } from "~/features/connect/challenge";

describe("appRedirect", () => {
  it("keeps the app scheme and Expo Go's address", () => {
    expect(appRedirect("soroisplit://connect")).toBe("soroisplit://connect");
    expect(appRedirect("exp://10.47.61.106:8081/--/connect")).toBe(
      "exp://10.47.61.106:8081/--/connect",
    );
  });

  it("sends anything else to the app scheme", () => {
    for (const value of [
      "",
      "https://evil.example/connect",
      "soroinotes://connect",
      "exp://host/--/connect?x=1",
      "javascript:alert(1)",
    ])
      expect(appRedirect(value)).toBe("soroisplit://connect");
  });
});

describe("desktopPort", () => {
  it("allows only user ports", () => {
    expect(desktopPort("53682")).toBe(53682);
    for (const value of ["", "80", "65536", "1.5", "x", undefined])
      expect(desktopPort(value)).toBe(0);
  });
});
