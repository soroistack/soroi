// Minimal types so the package builds without installing the frameworks. Apps use the real types.
declare module "@tanstack/react-router" {
  export function redirect(options: { href: string }): unknown;
}

declare module "@tanstack/react-start/server" {
  export function setCookie(name: string, value: string, options?: Record<string, unknown>): void;
  export function getRequestIP(options?: { xForwardedFor?: boolean }): string | undefined;
  export function getResponseHeaders(): Headers;
}

declare module "next/headers" {
  type ReadonlyHeaders = Headers;
  export function headers(): Promise<ReadonlyHeaders>;
  export function cookies(): Promise<{ set(name: string, value: string, options?: Record<string, unknown>): void }>;
}

declare module "next/navigation" {
  export function redirect(url: string): never;
}
