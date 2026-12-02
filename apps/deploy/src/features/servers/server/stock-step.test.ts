import type {
  StockFacts,
  StockWaitView,
} from "~/features/servers/server/stock-step";
import { describe, expect, it } from "vitest";
import {
  nextStockStep,
  recoverLaunch,
  RESIZE_TIMEOUT_MS,
  SHUTDOWN_TIMEOUT_MS,
  START_TIMEOUT_MS,
} from "~/features/servers/server/stock-step";

const START = new Date("2026-11-20T10:00:00Z");

function wait(overrides: Partial<StockWaitView> = {}): StockWaitView {
  return {
    operation: "server.create",
    status: "waiting",
    serverType: "cx33",
    startAfterResize: false,
    stepStartedAt: START,
    ...overrides,
  };
}

function facts(overrides: Partial<StockFacts> = {}): StockFacts {
  return { now: START, stock: "waiting", ...overrides };
}

const later = (ms: number) => new Date(START.getTime() + ms + 1);
const step = (view: StockWaitView, given: StockFacts) =>
  nextStockStep(view, given, "Helsinki");

describe("nextStockStep for a queued launch", () => {
  it("waits while the type is out of stock", () => {
    expect(step(wait(), facts())).toEqual({ kind: "stay" });
  });

  it("launches once the type is in stock", () => {
    expect(step(wait(), facts({ stock: "orderable" }))).toEqual({
      kind: "launch",
    });
  });

  it("fails when the location stops selling the type", () => {
    expect(step(wait(), facts({ stock: "gone" }))).toEqual({
      kind: "fail",
      error: "CX33 is no longer sold in Helsinki.",
      powerOn: false,
    });
  });

  it("leaves finished launches alone", () => {
    for (const status of ["done", "failed", "cancelled"] as const) {
      expect(step(wait({ status }), facts({ stock: "orderable" }))).toEqual({
        kind: "stay",
      });
    }
  });
});

describe("nextStockStep for a queued resize", () => {
  const resize = (overrides: Partial<StockWaitView> = {}) =>
    wait({ operation: "server.resize", ...overrides });
  const server = (status: string, serverType = "cx23") => ({
    status,
    serverType,
  });

  it("waits while the type is out of stock, even for a running server", () => {
    expect(step(resize(), facts({ server: server("running") }))).toEqual({
      kind: "stay",
    });
  });

  it("shuts a running server down when stock appears", () => {
    expect(
      step(resize(), facts({ stock: "orderable", server: server("running") })),
    ).toEqual({ kind: "shutdown" });
  });

  it("resizes a server that is already off without a shutdown", () => {
    expect(
      step(resize(), facts({ stock: "orderable", server: server("off") })),
    ).toEqual({ kind: "resize" });
  });

  it("waits for a server that is busy, e.g. rebuilding", () => {
    expect(
      step(
        resize(),
        facts({ stock: "orderable", server: server("rebuilding") }),
      ),
    ).toEqual({ kind: "stay" });
  });

  it("finishes when the server already has the type", () => {
    expect(
      step(resize(), facts({ server: server("running", "cx33") })),
    ).toEqual({ kind: "done" });
  });

  it("fails when the server is gone", () => {
    expect(step(resize(), facts({ server: null }))).toEqual({
      kind: "fail",
      error: "The server no longer exists.",
      powerOn: false,
    });
  });

  describe("while stopping", () => {
    const stopping = resize({ status: "stopping", startAfterResize: true });

    it("resizes once the server is off", () => {
      expect(
        step(stopping, facts({ stock: "orderable", server: server("off") })),
      ).toEqual({ kind: "resize" });
    });

    it("starts the server again and waits when the stock ran out", () => {
      expect(step(stopping, facts({ server: server("off") }))).toEqual({
        kind: "back_to_waiting",
        powerOn: true,
      });
    });

    it("waits for the shutdown up to 5 minutes", () => {
      expect(
        step(
          stopping,
          facts({
            stock: "orderable",
            server: server("stopping"),
            now: later(SHUTDOWN_TIMEOUT_MS - 2),
          }),
        ),
      ).toEqual({ kind: "stay" });
    });

    it("gives up after 5 minutes and leaves a running server running", () => {
      expect(
        step(
          stopping,
          facts({
            stock: "orderable",
            server: server("running"),
            now: later(SHUTDOWN_TIMEOUT_MS),
          }),
        ),
      ).toEqual({
        kind: "fail",
        error:
          "The server did not shut down within 5 minutes, so Soroi Deploy did not resize it.",
        powerOn: false,
      });
    });

    it("powers a half-stopped server back on when it gives up", () => {
      expect(
        step(
          stopping,
          facts({
            server: server("stopping"),
            now: later(SHUTDOWN_TIMEOUT_MS),
          }),
        ),
      ).toMatchObject({ kind: "fail", powerOn: true });
    });

    it("starts the server when a restart left the resize done", () => {
      expect(step(stopping, facts({ server: server("off", "cx33") }))).toEqual({
        kind: "start",
      });
    });
  });

  describe("while resizing", () => {
    it("starts the server once it has the new type", () => {
      expect(
        step(
          resize({ status: "resizing", startAfterResize: true }),
          facts({ server: server("off", "cx33") }),
        ),
      ).toEqual({ kind: "start" });
    });

    it("finishes without a start when the server was off before", () => {
      expect(
        step(
          resize({ status: "resizing", startAfterResize: false }),
          facts({ server: server("off", "cx33") }),
        ),
      ).toEqual({ kind: "done" });
    });

    it("waits while the type change runs", () => {
      expect(
        step(
          resize({ status: "resizing", startAfterResize: true }),
          facts({ server: server("off") }),
        ),
      ).toEqual({ kind: "stay" });
    });

    it("gives up after 20 minutes and starts the server again", () => {
      expect(
        step(
          resize({ status: "resizing", startAfterResize: true }),
          facts({ server: server("off"), now: later(RESIZE_TIMEOUT_MS) }),
        ),
      ).toMatchObject({ kind: "fail", powerOn: true });
    });
  });

  describe("while starting", () => {
    const starting = resize({ status: "starting", startAfterResize: true });

    it("finishes once the server runs", () => {
      expect(
        step(starting, facts({ server: server("running", "cx33") })),
      ).toEqual({ kind: "done" });
    });

    it("fails when the server does not start within 10 minutes", () => {
      expect(
        step(
          starting,
          facts({
            server: server("off", "cx33"),
            now: later(START_TIMEOUT_MS),
          }),
        ),
      ).toEqual({
        kind: "fail",
        error:
          "Resized to CX33, but the server did not start. Power it on from the server page.",
        powerOn: false,
      });
    });
  });
});

describe("recoverLaunch", () => {
  it("finishes a launch whose plan ran", () => {
    expect(recoverLaunch({ status: "executed", error: null })).toEqual({
      kind: "done",
    });
  });

  it("goes back to waiting when the plan never ran", () => {
    expect(recoverLaunch(null)).toEqual({
      kind: "back_to_waiting",
      powerOn: false,
    });
    expect(recoverLaunch({ status: "expired", error: null })).toEqual({
      kind: "back_to_waiting",
      powerOn: false,
    });
  });

  it("fails a launch that stopped half-way", () => {
    expect(recoverLaunch({ status: "executing", error: null })).toMatchObject({
      kind: "fail",
    });
    expect(recoverLaunch({ status: "failed", error: "No SSH key." })).toEqual({
      kind: "fail",
      error: "No SSH key.",
      powerOn: false,
    });
  });
});
