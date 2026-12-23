import type {
  NormalizedEvent,
  StackFrame,
} from "~/features/events/event-types";
import { describe, expect, it } from "vitest";
import {
  fingerprintParts,
  normalizeFunction,
} from "~/features/events/grouping";

function frame(fn: string, file: string, inApp = true): StackFrame {
  return { file, function: fn, line: 1, column: 1, inApp, context: null };
}

function event(overrides: Partial<NormalizedEvent>): NormalizedEvent {
  return {
    eventId: "e1",
    platform: "node",
    sdk: null,
    level: "error",
    timestamp: new Date(),
    release: null,
    environment: null,
    message: null,
    exception: null,
    request: null,
    user: null,
    tags: {},
    breadcrumbs: [],
    ...overrides,
  };
}

describe("grouping", () => {
  it("keeps one issue when the code moves and the message changes", () => {
    const a = event({
      exception: {
        type: "TypeError",
        message: "order 1 not found",
        frames: [
          frame("getOrder", "/app/src/orders.js"),
          frame("emit", "node:events", false),
        ],
      },
    });
    const b = event({
      exception: {
        type: "TypeError",
        message: "order 2 not found",
        frames: [{ ...frame("getOrder", "/srv/app/src/orders.js"), line: 40 }],
      },
    });
    expect(fingerprintParts(a)).toEqual(fingerprintParts(b));
  });

  it("tells apart two panics in one file of a stripped Rust build", () => {
    const panicAt = (line: number) =>
      event({
        platform: "rust",
        exception: {
          type: "panic",
          message: "called `Option::unwrap()` on a `None` value",
          frames: [{ ...frame("", "src/main.rs"), function: null, line }],
        },
      });
    expect(fingerprintParts(panicAt(10))).not.toEqual(
      fingerprintParts(panicAt(20)),
    );
  });

  it("names browser functions the same in Chrome and Firefox", () => {
    expect(normalizeFunction("HTMLDocument.onAction")).toBe("onAction");
    expect(
      normalizeFunction("async Object.showDeliveryDate [as delivery]"),
    ).toBe("showDeliveryDate");
    expect(normalizeFunction("onAction")).toBe("onAction");
  });

  it("groups errors without frames by their message, without ids", () => {
    const a = event({
      exception: {
        type: "Error",
        message: "User 1234 has no plan",
        frames: [],
      },
    });
    const b = event({
      exception: {
        type: "Error",
        message: "User 9876 has no plan",
        frames: [],
      },
    });
    expect(fingerprintParts(a)).toEqual(fingerprintParts(b));
  });
});
