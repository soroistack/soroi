// The script-tag build. It calls init itself:
// <script src=".../hibi.js" data-dsn="..."></script>
// <script src=".../hibi.js" data-key="pk_..." data-project="..."></script>
import * as Hibi from "./browser.js";

const script = document.currentScript as HTMLScriptElement | null;
const data = script?.dataset ?? {};
const common = { release: data.release, environment: data.environment };
if (data.dsn) Hibi.init({ dsn: data.dsn, ...common });
else if (data.key)
  Hibi.init({ key: data.key, project: data.project, url: data.url, ...common });
(window as unknown as { Hibi: typeof Hibi }).Hibi = Hibi;
