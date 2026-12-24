// Soroi Analytics and Soroi Monitor. The site id and the DSN are public: every browser sees them.
const ANALYTICS_SITE = "a72665de-d5f8-43e1-b248-dd6169a3826c";
const ERRORS_DSN = "https://2cd69e0df5018bbad8de2155cb91e8e8@monitor.soroi.dev/auth-kaarel-dev";

// <script> entries for the root route's head(). Only production builds report.
export function soroiTelemetryScripts() {
  if (!import.meta.env.PROD) return [];
  const scripts: Record<string, string | boolean>[] = [];
  if (ERRORS_DSN) {
    scripts.push({
      src: "https://monitor.soroi.dev/monitor.js",
      defer: true,
      "data-dsn": ERRORS_DSN,
      "data-environment": "production",
    });
  }
  if (ANALYTICS_SITE) {
    scripts.push({
      src: "https://analytics.soroi.dev/script.js",
      defer: true,
      "data-site": ANALYTICS_SITE,
    });
  }
  return scripts;
}
