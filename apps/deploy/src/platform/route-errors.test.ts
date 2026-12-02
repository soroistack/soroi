import { isNotFoundError, notFoundMessage } from "@soroi/ui";
import { isNotFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { describe, expect, it } from "vitest";
import { notFoundOnMissing, trpcErrorCode } from "~/platform/route-errors";

function trpcError(message: string, code: string) {
  return TRPCClientError.from({
    error: { message, code: -32004, data: { code } },
  });
}

function thrown(fn: () => never) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("Nothing was thrown.");
}

describe("notFoundOnMissing", () => {
  it("turns a tRPC NOT_FOUND into the router's 404 with the message", () => {
    const error = thrown(() =>
      notFoundOnMissing(trpcError("App not found.", "NOT_FOUND")),
    );
    expect(isNotFound(error)).toBe(true);
    expect(notFoundMessage((error as { data?: unknown }).data)).toBe(
      "App not found.",
    );
  });

  it("passes every other error on unchanged", () => {
    const forbidden = trpcError("No.", "FORBIDDEN");
    expect(thrown(() => notFoundOnMissing(forbidden))).toBe(forbidden);
    const plain = new Error("boom");
    expect(thrown(() => notFoundOnMissing(plain))).toBe(plain);
  });
});

describe("trpcErrorCode and notFoundMessage", () => {
  it("read only what is there", () => {
    expect(trpcErrorCode(trpcError("x", "CONFLICT"))).toBe("CONFLICT");
    expect(trpcErrorCode(new Error("x"))).toBeUndefined();
    expect(notFoundMessage(undefined)).toBeNull();
    expect(notFoundMessage({ message: "" })).toBeNull();
  });

  it("finds a tRPC NOT_FOUND by its shape for the shared error page", () => {
    expect(isNotFoundError(trpcError("Gone.", "NOT_FOUND"))).toBe(true);
    expect(isNotFoundError(trpcError("No.", "FORBIDDEN"))).toBe(false);
    expect(isNotFoundError(new Error("boom"))).toBe(false);
  });
});
