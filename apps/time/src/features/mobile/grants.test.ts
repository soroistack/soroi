import { describe, expect, it } from "vitest";
import { isChallenge } from "~/features/mobile/challenge";
import { challengeOf, putGrant, takeGrant } from "~/features/mobile/grants";

const grant = {
  token: "tm_abc",
  email: "mari@soroi.test",
  workspace: "Studio",
  workspaceId: "w1",
};
const verifier = "v".repeat(64);

describe("mobile grants", () => {
  it("makes S256 challenges", () => {
    expect(isChallenge(challengeOf(verifier))).toBe(true);
    expect(isChallenge("short")).toBe(false);
  });

  it("gives the grant once for the right verifier", () => {
    const code = putGrant(grant, challengeOf(verifier));
    expect(takeGrant(code, verifier)).toEqual(grant);
    expect(takeGrant(code, verifier)).toBeNull();
  });

  it("refuses a wrong verifier and burns the code", () => {
    const code = putGrant(grant, challengeOf(verifier));
    expect(takeGrant(code, "w".repeat(64))).toBeNull();
    expect(takeGrant(code, verifier)).toBeNull();
  });

  it("refuses an expired code", () => {
    const code = putGrant(grant, challengeOf(verifier), 0);
    expect(takeGrant(code, verifier, 3 * 60 * 1000)).toBeNull();
  });
});
