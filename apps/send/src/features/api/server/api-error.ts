/** A refusal of the public API, in Resend's shape: { statusCode, name, message }. */
export function apiError(
  statusCode: number,
  name: string,
  message: string,
  retryAfterSeconds?: number,
) {
  return Object.assign(new Error(message), {
    apiRefusal: { statusCode, name, message },
    retryAfterSeconds,
  });
}

export type ApiRefusal = ReturnType<typeof apiError>;

export function isApiError(error: unknown): error is ApiRefusal {
  return error instanceof Error && "apiRefusal" in error;
}
