/**
 * An SES refusal. `retry` is true when the same call can work later. `unsure` is true when
 * SES may have taken the e-mail anyway.
 */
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

// The connection never opened, so SES got nothing.
const NOT_CONNECTED = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/** Another try is possible, and SES surely does not have the e-mail. */
export function surelyNotSent(error: unknown) {
  if (!(error instanceof Error) || !canRetry(error)) return false;
  if ("sesUnsure" in error) return !error.sesUnsure;
  const cause = error.cause as { code?: string } | undefined;
  return NOT_CONNECTED.has(cause?.code ?? "");
}
