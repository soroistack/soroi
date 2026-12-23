// The Time server the extension talks to. Options can switch it to a local dev server.
export const SERVERS = {
  "https://time.soroi.dev": "Soroi (time.soroi.dev)",
  "http://time.soroi.localhost:3165": "Local dev server",
};

export async function serverUrl() {
  const { server } = await chrome.storage.local.get("server");
  return server in SERVERS ? server : "https://time.soroi.dev";
}

// The extension sends the person's Soroi cookie. Time checks that a POST comes from an extension.
export async function timerApi(path = "", body) {
  const base = await serverUrl();
  const response = await fetch(`${base}/api/timer${path}`, {
    method: body ? "POST" : "GET",
    credentials: "include",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) return { signedOut: true, base };
  if (!response.ok) throw new Error(data.error ?? "Soroi Time did not answer.");
  await showBadge(data.running);
  return { ...data, base };
}

export async function showBadge(running) {
  await chrome.action.setBadgeBackgroundColor({ color: "#1d8a99" });
  await chrome.action.setBadgeText({ text: running ? " " : "" });
  await chrome.action.setTitle({
    title: running
      ? `Soroi Time: ${running.description || "timer"} runs`
      : "Soroi Time",
  });
}
