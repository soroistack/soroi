import type { IncomingMessage } from "node:http";

export function originOf({ headers, socket }: IncomingMessage): string {
  const forwarded = headers["x-forwarded-proto"];
  const isSecure = forwarded ? String(forwarded).startsWith("https") : "encrypted" in socket;
  return `${isSecure ? "https" : "http"}://${headers.host ?? "localhost"}`;
}

export function pathnameOf(url: string): string {
  return url.split("?", 1)[0]!;
}
