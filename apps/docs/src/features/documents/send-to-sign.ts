import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import { appUrl } from "@soroi/suite/urls";
import { buildDocx } from "~/features/documents/docx-download";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

/**
 * Sends the document as .docx to Soroi Sign and opens it there. The browser sends the shared
 * session cookie, so Sign files it under the same person and workspace.
 */
export async function sendToSign(
  tab: Window | null,
  input: { title: string; body: DocNode; pageSize: PageSize },
) {
  try {
    const { title, name, blob } = await buildDocx(input);
    const form = new FormData();
    form.set("file", new File([blob], name, { type: blob.type }));
    form.set("title", title);
    form.set("source", "docs");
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
