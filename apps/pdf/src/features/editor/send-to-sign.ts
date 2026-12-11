import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

/**
 * Sends the PDF as it looks now, unsaved changes included, to Soroi Sign and opens it there.
 * The browser sends the shared session cookie, so Sign files it under the same person.
 */
export async function sendToSign(
  bytes: () => Promise<Uint8Array>,
  name: string,
) {
  // Opened before the first await: a window opened later counts as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const pdf = await bytes();
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array(pdf)], name, { type: "application/pdf" }),
    );
    form.set("source", "pdf");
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
