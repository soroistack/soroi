import { describe, expect, test } from "vitest";
import { displayName, initials } from "~/features/accounts/accounts";

describe("names", () => {
  test("falls back to the e-mail name", () => {
    expect(displayName({ name: null, email: "ann@x.dev" })).toBe("ann");
    expect(displayName({ name: "  ", email: "ann@x.dev" })).toBe("ann");
  });

  test("initials take the first and last word", () => {
    expect(initials({ name: "Ann Mari Tamm", email: "a@x.dev" })).toBe("AT");
    expect(initials({ name: null, email: "bob@x.dev" })).toBe("BO");
  });
});
