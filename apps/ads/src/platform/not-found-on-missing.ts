import { notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";

const HIDDEN = new Set(["NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"]);

// Shows the 404 page when a route param points at a record that is missing, malformed or not yours.
export async function notFoundOnMissing<T>(load: Promise<T>) {
  try {
    return await load;
  } catch (error) {
    if (error instanceof TRPCClientError && HIDDEN.has(error.data?.code))
      throw notFound();
    throw error;
  }
}
