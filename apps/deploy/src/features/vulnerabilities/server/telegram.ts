import type { Patch } from "~/features/vulnerabilities/server/patches";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const link = (url: string, text: string) =>
  `<a href="${escape(url)}">${escape(text)}</a>`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

// Patches with many CVEs list the worst few. The page has the rest.
const SHOWN_CVES = 4;

// One message per patch. The first line shows in the phone notification: product, how bad, and the fix.
export function formatPatchMessage(
  p: Patch,
  fixReleasedAt: string | undefined,
  pageUrl: string,
) {
  const emoji = p.malware ? "☠️" : p.exploited ? "🔥" : "🔴";
  const what = p.malware
    ? "malicious release"
    : p.exploited
      ? "exploited in the wild"
      : "critical";
  const count =
    p.alerts.length > 1 ? ` · ${p.alerts.length} vulnerabilities` : "";
  const dates = [
    p.reported && `Reported ${day(p.reported)}.`,
    fixReleasedAt && `Fix released ${day(fixReleasedAt)}.`,
  ]
    .filter(Boolean)
    .join(" ");
  return [
    `${emoji} <b>${escape(p.watch)}</b> · ${what}${count}`,
    `<b>${escape(p.lead.title)}</b>`,
    p.fix ? `Fixed in ${escape(p.fix)}` : "No fixed version yet",
    ...(dates ? [dates] : []),
    "",
    ...p.alerts
      .slice(0, SHOWN_CVES)
      .map((a) => `· ${link(a.url, a.id)} ${escape(a.title)}`),
    ...(p.alerts.length > SHOWN_CVES
      ? [`and ${p.alerts.length - SHOWN_CVES} more`]
      : []),
    ...p.distro.map(
      (d) => `📦 ${link(d.url, d.id)} ${escape(d.fix ?? d.title)}`,
    ),
    "",
    link(pageUrl, "How to fix"),
  ].join("\n");
}

export type TelegramResult = { ok: true } | { ok: false; reason: string };

export async function sendTelegram(
  fetchFn: typeof fetch,
  config: { token: string; chatId: string },
  html: string,
): Promise<TelegramResult> {
  const res = await fetchFn(
    `https://api.telegram.org/bot${config.token}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: config.chatId,
        text: html,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
    },
  );
  // The bot token is in the URL, so the error names only the status.
  return res.ok ? { ok: true } : { ok: false, reason: `HTTP ${res.status}` };
}
