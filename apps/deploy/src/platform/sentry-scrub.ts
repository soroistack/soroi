// Removes secrets from a Sentry event before it leaves the process. Used by the server and the browser.

const FILTERED = "[Filtered]";

// Keys whose values are never sent, at any depth. Matches the audit log's secret key names and more.
const SECRET_KEY =
  /token|password|passwd|secret|api[-_]?key|authorization|cookie|cipher|private[-_]?key|^encrypted|credential|^dsn$|^env$|auth[-_]?code|signature/i;

// Secret-looking values inside free text (error messages, breadcrumbs, URLs).
const SECRET_VALUES: [RegExp, string][] = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${FILTERED}`],
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]+/g, FILTERED],
  [/\bwhsec_[A-Za-z0-9]+/g, FILTERED],
  [/\bre_[A-Za-z0-9_]{16,}/g, FILTERED],
  [/\b(gh[pousr]|github_pat)_[A-Za-z0-9_]{20,}/g, FILTERED],
  [/\bglpat-[A-Za-z0-9_-]{16,}/g, FILTERED],
  [/\bsk-ant-[A-Za-z0-9_-]{16,}/g, FILTERED],
  [/\b(pk1|sk1)_[A-Za-z0-9_]{16,}/g, FILTERED],
  // Dokkr's own tokens: "<3 letters>_<43 base64url chars>" from generateToken.
  [/\b[a-z]{3}_[A-Za-z0-9_-]{40,}/g, FILTERED],
  // Passwords in connection strings: scheme://user:password@host.
  [/([a-z][a-z0-9+.-]*:\/\/[^\s:/@]*:)[^\s@/]+@/gi, `$1${FILTERED}@`],
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    FILTERED,
  ],
];

export function scrubText(text: string) {
  return SECRET_VALUES.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text,
  );
}

function scrubValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return scrubText(value);
  if (depth > 12 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((item) => scrubValue(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SECRET_KEY.test(key) ? FILTERED : scrubValue(item, depth + 1),
    ]),
  );
}

// Request bodies may hold env values, passwords or auth codes, so they are dropped, not scrubbed.
export function scrubSentryEvent<T extends object>(event: T): T {
  const scrubbed = scrubValue(event, 0) as T & {
    request?: { data?: unknown; cookies?: unknown; query_string?: unknown };
    user?: Record<string, unknown>;
  };
  if (scrubbed.request) {
    delete scrubbed.request.data;
    delete scrubbed.request.cookies;
    if (scrubbed.request.query_string !== undefined) {
      scrubbed.request.query_string = FILTERED;
    }
  }
  if (scrubbed.user) {
    scrubbed.user = scrubbed.user.id ? { id: scrubbed.user.id } : {};
  }
  return scrubbed;
}
