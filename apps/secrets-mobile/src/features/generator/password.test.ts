import { describe, expect, it } from "vitest";
import { generatePassword } from "~/features/generator/password";

describe("generatePassword", () => {
  it("has every class and the length", () => {
    for (let i = 0; i < 50; i++) {
      const value = generatePassword(20);
      expect(value).toHaveLength(20);
      expect(value).toMatch(/[a-z]/);
      expect(value).toMatch(/[A-Z]/);
      expect(value).toMatch(/[2-9]/);
      expect(value).toMatch(/[-_.!@#%+=]/);
      expect(value).not.toMatch(/[0O1lI]/);
    }
    expect(generatePassword(16, false)).toMatch(/^[a-zA-Z2-9]{16}$/);
  });
});
