/** An SES refusal. `retry` is true when the same call can work later. */
export function sesError(message: string, retry: boolean, unsure = false) {
  return Object.assign(new Error(message), {
    sesRetry: retry,
    sesUnsure: unsure,
  });
}

/** Unknown errors, like a lost connection, are worth another try. */
export function canRetry(error: unknown) {
  return !(error instanceof Error && "sesRetry" in error && !error.sesRetry);
}

const NOT_CONNECTED = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
]);

export function surelyNotSent(error: unknown) {
  if (!(error instanceof Error) || !canRetry(error)) return false;
  if ("sesUnsure" in error) return !error.sesUnsure;
  const cause = error.cause as { code?: string } | undefined;
  return NOT_CONNECTED.has(cause?.code ?? "");
}
