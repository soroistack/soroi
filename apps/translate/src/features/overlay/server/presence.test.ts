import { describe, expect, it } from "vitest";
import {
  leavePresence,
  roomOf,
  updatePresence,
} from "~/features/overlay/server/presence";

function cursor(session: string, x: number | null = 0.5) {
  return {
    session,
    userId: `user-${session}`,
    name: session,
    x,
    y: 100,
    editing: false,
  };
}

describe("presence", () => {
  const room = roomOf("p1", "http://localhost:3051", "/checkout");

  it("returns the other people on the same page only", () => {
    updatePresence(room, cursor("mari"), 1000);
    expect(updatePresence(room, cursor("kaarel"), 1100)).toEqual([
      { ...cursor("mari") },
    ]);
    expect(
      updatePresence(
        roomOf("p1", "http://localhost:3051", "/"),
        cursor("x"),
        1100,
      ),
    ).toEqual([]);
  });

  it("drops cursors that stopped reporting, and ones that left", () => {
    updatePresence(room, cursor("old"), 0);
    expect(
      updatePresence(room, cursor("new"), 10_000).map((other) => other.session),
    ).not.toContain("old");
    leavePresence(room, "new");
    expect(updatePresence(room, cursor("solo"), 10_100)).toEqual([]);
  });
});
