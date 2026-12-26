import { describe, expect, it } from "vitest";
import { callGoesOn } from "~/features/summary/server/service";

const HOUR = 3_600_000;
const joined = (ago: number) => ({ seenAt: new Date(Date.now() - ago) });

describe("callGoesOn", () => {
  it("starts a new call when the room is empty, so old notes stay closed", () => {
    expect(callGoesOn(joined(HOUR), 0)).toBe(false);
    expect(callGoesOn(joined(HOUR), 2)).toBe(true);
  });

  it("waits for LiveKit to list a room someone just joined", () => {
    expect(callGoesOn(joined(5000), 0)).toBe(true);
  });

  it("does not keep a call open for days when LiveKit does not answer", () => {
    expect(callGoesOn(joined(HOUR), null)).toBe(true);
    expect(callGoesOn(joined(13 * HOUR), null)).toBe(false);
  });
});
