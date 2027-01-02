// Response headers on every route: nitro routeRules (nitro.config.ts) for normal responses and
// server-plugins/security-headers.ts for errors. Caddy adds only the ones a response lacks.
// No imports: nitro.config.ts loads this file without the `~` alias.

const REPORTS = [
  "https://monitor.soroi.dev",
  "https://issues.soroi.dev",
  "https://analytics.soroi.dev",
];

// TanStack Start writes inline hydration scripts and does not pass a nonce to React's stream yet,
// so scripts need 'unsafe-inline'. Everything else is locked to Dokkr and the Soroi apps that take reports.
const directives: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'"],
  // React and Motion write style attributes.
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  // Fonts are bundled (@fontsource), never loaded from a CDN.
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", ...REPORTS],
  "frame-src": ["'none'"],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

export const CONTENT_SECURITY_POLICY = Object.entries(directives)
  .map(([name, sources]) => `${name} ${sources.join(" ")}`)
  .join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": CONTENT_SECURITY_POLICY,
  // Browsers ignore HSTS on plain http, so this is safe on localhost.
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy":
    "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), payment=()",
  "cross-origin-opener-policy": "same-origin-allow-popups",
};
