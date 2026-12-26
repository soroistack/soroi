import type { summaryOf } from "~/features/monitors/states";

type Summary = ReturnType<typeof summaryOf>;

const COLORS: Record<Summary["state"], string> = {
  operational: "#2f9e65",
  degraded: "#c98a12",
  down: "#d23b2f",
  maintenance: "#4f7fd0",
};

const SHORT: Record<Summary["state"], string> = {
  operational: "operational",
  degraded: "degraded",
  down: "outage",
  maintenance: "maintenance",
};

// Rough width of 11 px system sans text. The badge needs no exact fit.
const textWidth = (text: string) => Math.round(text.length * 6.4 + 12);

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function badgeSvg(summary: Summary | null) {
  const label = "status";
  const value = summary ? SHORT[summary.state] : "unknown";
  const color = summary ? COLORS[summary.state] : "#8a90a0";
  const left = textWidth(label);
  const right = textWidth(value) + 10;
  const width = left + right;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${escape(`${label}: ${summary?.text ?? value}`)}"><title>${escape(summary?.text ?? "Unknown")}</title><clipPath id="r"><rect width="${width}" height="20" rx="4"/></clipPath><g clip-path="url(#r)"><rect width="${left}" height="20" fill="#1c2233"/><rect x="${left}" width="${right}" height="20" fill="${color}"/></g><circle cx="${left + 8}" cy="10" r="3" fill="#fff"/><g fill="#fff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="11"><text x="${left / 2}" y="14" text-anchor="middle">${label}</text><text x="${left + 14}" y="14">${escape(value)}</text></g></svg>`;
}
