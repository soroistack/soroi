// One address per thread, so a shared link with tracking parts does not bring the same thread twice.
export function threadUrl(address: string) {
  const url = new URL(address);
  url.protocol = "https:";
  url.hash = "";
  url.hostname = url.hostname
    .replace(/^(www|old|new|mobile|m)\./, "")
    .replace(/^twitter\.com$/, "x.com");
  const id = url.searchParams.get("id");
  url.search =
    url.hostname === "news.ycombinator.com" && id
      ? `?id=${encodeURIComponent(id)}`
      : "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}
