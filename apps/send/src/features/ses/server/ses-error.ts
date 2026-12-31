/** An SES refusal. `retry` is true when the same call can work later. */
export function sesError(message: string, retry: boolean) {
  return Object.assign(new Error(message), { sesRetry: retry });
}

/** Unknown errors, like a lost connection, are worth another try. */
export function canRetry(error: unknown) {
  return !(error instanceof Error && "sesRetry" in error && !error.sesRetry);
}
