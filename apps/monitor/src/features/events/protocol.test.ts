import { describe, expect, it } from "vitest";
import { eventSchema, toNormalizedEvent } from "~/features/events/protocol";

const receivedAt = new Date("2026-11-28T10:00:00Z");

describe("protocol", () => {
  it("accepts the smallest event", () => {
    const parsed = eventSchema.parse({ exception: { type: "TimeoutError" } });
    const event = toNormalizedEvent(parsed, receivedAt, "1.2.3.4");
    expect(event.exception?.type).toBe("TimeoutError");
    expect(event.level).toBe("error");
    expect(event.timestamp).toEqual(receivedAt);
    expect(event.user?.ipAddress).toBe("1.2.3.4");
  });

  it("marks vendor frames as library code when the SDK does not say", () => {
    const parsed = eventSchema.parse({
      exception: {
        type: "Error",
        frames: [
          { file: "/app/vendor/laravel/framework/src/Router.php", line: 9 },
          { file: "/app/app/Http/Controllers/OrderController.php", line: 3 },
        ],
      },
    });
    const frames = toNormalizedEvent(parsed, receivedAt, null).exception
      ?.frames;
    expect(frames?.map((frame) => frame.inApp)).toEqual([false, true]);
  });

  it("replaces a clock that is a day off with the time it arrived", () => {
    const parsed = eventSchema.parse({
      message: "hi",
      timestamp: "2020-01-01T00:00:00Z",
    });
    expect(toNormalizedEvent(parsed, receivedAt, null).timestamp).toEqual(
      receivedAt,
    );
  });

  it("rejects a frame list that is not a list", () => {
    expect(
      eventSchema.safeParse({ exception: { type: "E", frames: "x" } }).success,
    ).toBe(false);
  });
});
