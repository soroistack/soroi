import type { ListMode } from "~/features/browser/types";

// The file itself: inline for previews, or as a download.
export function contentUrl(id: string, mode: ListMode, download = false) {
  const params = new URLSearchParams();
  if (mode.kind === "link") params.set("s", mode.token);
  if (download) params.set("download", "1");
  const query = params.toString();
  return `/api/content/${id}${query ? `?${query}` : ""}`;
}
