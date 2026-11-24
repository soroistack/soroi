import { notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";

// A loader's NOT_FOUND from tRPC becomes the router's not-found page, which also sets the 404 status.
export async function orNotFound<T>(load: Promise<T>) {
  try {
    return await load;
  } catch (error) {
    if (
      error instanceof TRPCClientError &&
      (error.data as { code?: string } | undefined)?.code === "NOT_FOUND"
    ) {
      throw notFound();
    }
    throw error;
  }
}
