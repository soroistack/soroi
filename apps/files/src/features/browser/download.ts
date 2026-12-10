import type { ListMode } from "~/features/browser/types";
import { contentUrl } from "~/features/browser/content-url";

/**
 * Downloads one file as it is, or folders and selections as one zip. Many ids go in a POST form,
 * because a long selection does not fit in a URL. The answer is an attachment, so the page stays.
 */
export function download(
  items: { id: string; kind: string }[],
  mode: ListMode,
) {
  const [first] = items;
  if (!first) return;
  if (items.length === 1 && first.kind === "file") {
    window.location.assign(contentUrl(first.id, mode, true));
    return;
  }
  const token =
    mode.kind === "link" ? `?s=${encodeURIComponent(mode.token)}` : "";
  if (items.length === 1) {
    window.location.assign(
      `/api/zip${token}${token ? "&" : "?"}id=${first.id}`,
    );
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `/api/zip${token}`;
  form.hidden = true;
  for (const item of items) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "id";
    input.value = item.id;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
  form.remove();
}
