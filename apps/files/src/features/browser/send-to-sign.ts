import type { Item } from "~/features/browser/types";
import { appUrl } from "@soroi/suite/urls";
import { contentUrl } from "~/features/browser/content-url";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

/**
 * Copies a file to Soroi Sign and opens it there. The browser sends the shared session cookie,
 * so Sign files it under the same person and workspace.
 */
export async function sendToSign(item: Item, { newTab = true } = {}) {
  // Opened before the upload: a window opened after an await counts as a pop-up.
  const tab = newTab ? window.open("", "_blank") : null;
  try {
    const file = await fetch(contentUrl(item.id, { kind: "member" }, true));
    if (!file.ok) throw new Error("The file could not be read.");
    const form = new FormData();
    form.set(
      "file",
      new File([await file.blob()], item.name, { type: item.mime }),
    );
    form.set("source", "files");
    const response = await fetch(appUrl("sign", SOROI_DOMAIN, "/api/import"), {
      method: "POST",
      body: form,
      credentials: "include",
    });
    const result = (await response.json()) as {
      url?: string;
      message?: string;
    };
    if (!response.ok || !result.url)
      throw new Error(result.message ?? "Soroi Sign did not take the file.");
    if (tab) tab.location.href = result.url;
    else window.location.assign(result.url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
