import type { ApiDoc } from "~/features/api-doc/api-doc";
import { createRoot } from "react-dom/client";
import { publicApi } from "~/features/publishing/public-doc";
import { SitePage } from "~/site-page/SitePage";
import { SitePageError } from "~/site-page/SitePageError";

import "./site-page.css";

const root = document.getElementById("soroi-apis")!;
const page = createRoot(root);

try {
  const response = await fetch(root.dataset.doc!);
  if (!response.ok) throw new Error(`${response.status}`);
  const doc = (await response.json()) as ApiDoc;
  page.render(
    <SitePage
      api={publicApi(doc, {
        leftOut: [],
        publicServers: (doc.servers ?? []).map((server) => server.url),
      })}
    />,
  );
} catch (error) {
  console.error(error);
  page.render(<SitePageError />);
}
