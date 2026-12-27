// The script-tag build. It calls init itself:
// <script src=".../monitor.js" data-dsn="..."></script>
// <script src=".../monitor.js" data-key="pk_..." data-project="..."></script>
import * as Errors from "./browser.js";

const script = document.currentScript as HTMLScriptElement | null;
const data = script?.dataset ?? {};
const common = { release: data.release, environment: data.environment };
if (data.dsn) Errors.init({ dsn: data.dsn, ...common });
else if (data.key)
  Errors.init({ key: data.key, project: data.project, url: data.url, ...common });
(window as unknown as { SoroiMonitor: typeof Errors }).SoroiMonitor = Errors;
