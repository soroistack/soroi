import { notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";

export function trpcErrorCode(error: unknown) {
  return error instanceof TRPCClientError
    ? (error.data as { code?: string } | undefined)?.code
    : undefined;
}

// For a loader's .catch: a missing resource, one of another workspace or a malformed ID shows the
// 404 page with the server's message, e.g. "App not found." Other errors go to the error page.
export function notFoundOnMissing(error: unknown): never {
  if (
    error instanceof TRPCClientError &&
    trpcErrorCode(error) === "NOT_FOUND"
  ) {
    throw notFound({ data: { message: error.message } });
  }
  throw error;
}

// The message a 404 carries, if a loader gave one.
export function notFoundMessage(data: unknown) {
  if (typeof data !== "object" || data === null) return null;
  const message = (data as { message?: unknown }).message;
  return typeof message === "string" && message !== "" ? message : null;
}
