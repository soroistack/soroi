import type { AuthError, Fail } from "@kaaarel/auth";
import { AuthException, messages } from "@kaaarel/auth";
import { TRPCError } from "@trpc/server";

function toTrpc(code: AuthError) {
  return new TRPCError({
    code:
      code === "forbidden"
        ? "FORBIDDEN"
        : code === "not_found"
          ? "NOT_FOUND"
          : "BAD_REQUEST",
    message: messages.en[code],
  });
}

// Turns an auth `{ ok: false }` result or AuthException into a tRPC error with the package's message.
export async function unwrapAuth<T>(call: () => Promise<T | Fail<AuthError>>) {
  try {
    const result = await call();
    if (
      result &&
      typeof result === "object" &&
      "ok" in result &&
      result.ok === false
    ) {
      throw toTrpc((result as Fail<AuthError>).error);
    }
    return result as Exclude<T, Fail<AuthError>>;
  } catch (error) {
    if (error instanceof AuthException) throw toTrpc(error.code);
    throw error;
  }
}
