// Removes secrets from text before it leaves the server: log lines and error messages.
const SECRET_KEY = /SECRET|TOKEN|PASS|KEY|CREDENTIAL|PRIVATE|DSN|AUTH/;

const PATTERNS: [RegExp, string][] = [
  // user:password@ in URLs, e.g. a DATABASE_URL a build prints.
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[redacted]@"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, "[redacted]"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, "[redacted]"],
  [/\bglpat-[A-Za-z0-9_-]{20,}/g, "[redacted]"],
];

// Short values of ordinary keys ("true", "3000") would black out half a build log, so they stay.
export function secretValues(input: {
  env?: Record<string, string>;
  tokens?: (string | undefined)[];
}) {
  const values = new Set<string>();
  for (const [key, value] of Object.entries(input.env ?? {})) {
    if (value.length >= (SECRET_KEY.test(key) ? 3 : 6)) values.add(value);
    // A multi-line value (a PEM key) can show up one line at a time.
    for (const part of value.split("\n")) {
      if (part.trim().length >= 12) values.add(part.trim());
    }
  }
  for (const token of input.tokens ?? []) {
    if (token && token.length >= 3) values.add(token);
  }
  return [...values].sort((a, b) => b.length - a.length);
}

// For what a running app prints. Only secret-looking keys count, so "production" or a host name
// in an ordinary variable still reads normally.
export function runtimeSecretValues(env: Record<string, string>) {
  const secret = Object.fromEntries(
    Object.entries(env).filter(([key]) => SECRET_KEY.test(key)),
  );
  return secretValues({ env: secret });
}

export function createScrubber(secrets: string[]) {
  return (text: string) => {
    // Patterns first: a short secret inside a token would otherwise break the token's pattern.
    let result = text;
    for (const [pattern, replacement] of PATTERNS) {
      result = result.replace(pattern, replacement);
    }
    for (const secret of secrets)
      result = result.replaceAll(secret, "[redacted]");
    return result;
  };
}

export type Scrub = ReturnType<typeof createScrubber>;
