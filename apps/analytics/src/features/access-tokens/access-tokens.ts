// Tokens start with this prefix, so secret scanners can find leaked ones.
export const TOKEN_PREFIX = "glc_";

export function bearerToken(headers: Headers) {
  const value = headers.get("authorization") ?? "";
  const match = /^bearer\s+(\S+)$/i.exec(value.trim());
  return match?.[1] ?? null;
}
